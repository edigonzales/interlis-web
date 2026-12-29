package guru.interlis.wasm.xtf;

import guru.interlis.compiler.*;
import guru.interlis.workspace.*;
import guru.interlis.explorer.projection.Projection;
import guru.interlis.explorer.projection.ProjectionSchema;
import guru.interlis.execution.CancellationToken;
import guru.interlis.execution.OperationCancelledException;
import guru.interlis.source.*;
import guru.interlis.transfer.*;
import guru.interlis.xtf.XtfHeaderProbe;
import guru.interlis.xtf23.Xtf23Exception;
import guru.interlis.xtf24.Xtf24Exception;
import org.teavm.jso.JSExport;
import org.teavm.jso.JSBody;
import org.teavm.jso.JSObject;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Isolated browser probe. The decoder keeps one reader per worker. */
public final class XtfEntryPoint {
    private XtfEntryPoint() {}
    public static void main(String[] args) {}
    private static TransferReader reader;

    private static BrowserXtf input;
    private static Projection projection;
    private static final Map<SourceId, SourceText> sources = new java.util.LinkedHashMap<>();

    @JSBody(params={"output", "values"}, script="output.push(values);")
    private static native void push(JSObject output, String[] values);

    /** Inspect declarations without retaining the transfer body. */
    @JSExport public static String inspectFile(JSObject file, JSObject roots) {
        close();
        try {
            input = new BrowserXtf(file, CancellationToken.none());
            input.header().models().forEach((name, version) ->
                    push(roots, new String[]{name, version.orElse(null)}));
            return input.header().encoding().name();
        } catch (XtfHeaderProbe.InvalidHeader e) {
            return "HEADER_ERROR:" + e.getMessage();
        } catch (IOException e) {
            return "HEADER_IO:" + e.getMessage();
        }
    }

    /** Supply one verified repository source from the host's resolved closure. */
    @JSExport public static void addModel(String url, String text) {
        var id = new SourceId(url);
        sources.put(id, new SourceText(id, new SourceRevision(1), text));
    }

    /** Compile locally so the reader and projection use the same immutable plan. */
    @JSExport public static String prepareImport(JSObject sink, JSObject schema) {
        var roots = input.header().models().entrySet().stream().<ModelSelector>map(entry ->
                new ModelSelector.ByName(entry.getKey(), entry.getValue(), Optional.empty())).toList();
        var defaults = CompilerOptions.defaults();
        var language = switch (input.header().encoding()) {
            case XTF23 -> guru.interlis.model.LanguageVersion.ILI23;
            case XTF24 -> guru.interlis.model.LanguageVersion.ILI24;
        };
        var options = new CompilerOptions(defaults.semanticProfile(), java.util.Set.of(language),
                defaults.warningPolicy(), defaults.budget(), defaults.overlays());
        // Raw SourceSet.of(texts) has no dependency bindings. Resolve the verified
        // inventory with the same SDK workspace used by the catalog client.
        var config = WorkspaceConfiguration.defaults();
        var local = new WorkspaceConfiguration(options, config.resolutionPolicy(),
                config.resolverCatalog(), config.cacheLimits());
        CompilationOutcome result;
        try (var workspace = Workspaces.create(CompilerEngines.create(), local)) {
            var updates = sources.values().stream().map(source -> new SourceUpdate(source.id(),
                    new SourceExpectation.Absent(), new SourceChange.Replace(source.text()))).toList();
            workspace.applyBatch(updates, workspace.currentRevision());
            var request = new WorkspaceCompileRequest(workspace.currentRevision(), roots);
            result = workspace.compile(request, CancellationToken.none());
        } finally {
            sources.clear();
        }
        if (result instanceof CompilationOutcome.Rejected rejected) {
            var errors = rejected.analysis().diagnostics().stream()
                    .filter(d -> d.severity().name().equals("ERROR"))
                    .limit(3).map(d -> d.code().toString() + " " + d.arguments()).toList();
            return "COMPILER_ERROR: " + errors;
        }
        if (result instanceof CompilationOutcome.Failed failure) return "COMPILER_FAILURE: " + failure.error().code();
        if (!(result instanceof CompilationOutcome.Succeeded success)) return "COMPILER_ERROR";
        var planning = TransferPlanner.plan(success.schema(), TransferPlanner.Names.DECLARED);
        if (!(planning instanceof TransferPlanningResult.Ready ready)) return "PLAN_ERROR";
        plan = ready.plan();
        reader = input.open(plan);
        projection = new Projection(reader, CancellationToken.none(), row -> emit(sink, row), (table, cells) -> {
            var values = new String[cells.length + 1];
            values[0] = table;
            for (int i = 0; i < cells.length; i++) {
                if (cells[i] instanceof byte[] bytes) {
                    var hex = new StringBuilder();
                    for (byte b : bytes) hex.append(Integer.toHexString(256 + (b & 255)), 1, 3);
                    values[i+1] = hex.toString();
                } else if (cells[i] != null) values[i+1] = cells[i].toString();
            }
            push(sink, values);
        });
        push(schema, new String[]{ProjectionSchema.TRANSFER, ProjectionSchema.BASKET, ProjectionSchema.OBJECT,
                ProjectionSchema.SCALAR, ProjectionSchema.REFERENCE, ProjectionSchema.STATE,
                ProjectionSchema.ELEMENT, ProjectionSchema.ASSOCIATION, ProjectionSchema.ROLE,
                ProjectionSchema.GEOMETRY.replace(" USING COMPRESSION DICT_FSST", ""),
                ProjectionSchema.ORDER_KEY, ProjectionSchema.MEAN, ProjectionSchema.RESOLVE_REFERENCES});
        return "READY";
    }

    // No exact number, timestamp or identifier crosses the JS boundary as a double.
    private static void emit(JSObject sink, Projection.Row row) {
        Object[] cells = switch (row) {
            case Projection.TransferRow r -> new Object[]{"transfer", r.singleton(), r.header()};
            case Projection.BasketRow r -> new Object[]{"basket", r.position(), r.bid(), r.metadata()};
            case Projection.ObjectRow r -> new Object[]{"object", r.position(), r.basketPosition(), r.type(),
                    r.tid(), r.oid(), r.identity(), r.consistency(), r.fields()};
            case Projection.Scalar r -> new Object[]{"scalar", r.objectPosition(), r.path(), r.text(), r.integer(),
                    r.number(), r.bool(), r.date(), r.decimal(), r.plain(), r.time(), r.timestamp()};
            case Projection.ReferenceRow r -> new Object[]{"reference", r.sourcePosition(), r.position(), r.slot(),
                    r.value(), r.targetKey(), r.stable(), r.targetBasket(), r.external(), r.targetPosition(), r.path()};
        };
        var values = new String[cells.length];
        for (int i = 0; i < cells.length; i++) {
            if (cells[i] != null) values[i] = cells[i].toString();
        }
        push(sink, values);
    }

    @JSBody(params={"sink"}, script="return sink.full;")
    private static native boolean full(JSObject sink);

    /** Stop between events for backpressure. EOF is reported only after reader verification. */
    @JSExport public static String pump(JSObject sink) {
        try {
            while (!full(sink)) if (!projection.advance()) return "EOF";
            return "MORE";
        } catch (Xtf23Exception e) {
            return "XTF23:" + e.reason() + ":" + e.line() + ":" + e.column();
        } catch (Xtf24Exception e) {
            return "XTF24:" + e.reason() + ":" + e.line() + ":" + e.column();
        }
    }

    /** Worker-local catalog for SQL completion. Offsets are UTF-16 code units. */
    private static guru.interlis.explorer.projection.SqlCatalog catalog = ProjectionSchema.catalog(List.of());

    @JSExport public static void setFunctions(String names) {
        catalog = ProjectionSchema.catalog(names.isEmpty() ? List.of() : List.of(names.split("\n")));
    }

    @JSExport public static void completeSql(String sql, int caret, JSObject output) {
        for (var item : catalog.complete(sql, caret)) {
            push(output, new String[]{item.text(), item.description(),
                    Integer.toString(item.start()), Integer.toString(item.end())});
        }
    }

    /** Diagnostic output for small fixtures only. */
    @JSExport public static String project(String sql) {
        var catalog = ProjectionSchema.catalog(List.of());
        var result = new StringBuilder();
        for (var suggestion : catalog.complete(sql, sql.length())) {
            result.append(suggestion.text()).append('@').append(suggestion.start()).append(' ');
        }
        int[] count = {0};
        var projection = new Projection(reader, CancellationToken.none(), row -> {
            count[0]++;
            if (result.length() >= 65536) return;
            switch (row) {
                case Projection.TransferRow t -> result.append("|T").append(t.header());
                case Projection.BasketRow b -> result.append("|B").append(b.position()).append(':').append(b.bid());
                case Projection.ObjectRow o -> result.append("|O").append(o.position()).append(':')
                        .append(o.basketPosition()).append(':').append(o.fields());
                case Projection.Scalar s -> result.append("|S").append(s.path()).append('=')
                        .append(s.text() == null ? s.plain() : s.text())
                        .append(':').append(s.integer()).append(':').append(s.decimal());
                case Projection.ReferenceRow r -> result.append("|R").append(r.path()).append('=').append(r.targetKey());
            }
        });
        while (projection.advance()) { /* collect fixture */ }
        return result.length() >= 65536 ? "rows:" + count[0] : result.toString();
    }

    /** Probe for one self-contained model. Production callers supply a checked transfer plan. */
    @JSExport public static String open(JSObject file, String modelText) {
        close();
        var token = CancellationToken.none();
        try {
            var input = new BrowserXtf(file, token);
            var header = input.header();
            var source = new SourceText(new SourceId("memory:/model.ili"),new SourceRevision(1),modelText);
            var request = new CompilationRequest(List.of(new ModelSelector.BySource(source.id())),
                    SourceSet.of(Map.of(source.id(),source)),CompilerOptions.defaults());
            var result = CompilerEngines.create().compile(request,token);
            if (!(result instanceof CompilationOutcome.Succeeded success)) return "COMPILER_ERROR";
            var planning = TransferPlanner.plan(success.schema(),TransferPlanner.Names.DECLARED);
            if (!(planning instanceof TransferPlanningResult.Ready ready)) return "PLAN_ERROR";
            plan = ready.plan();
        reader = input.open(plan);
            return header.encoding().name()+":"+String.join(",",header.models().keySet());
        } catch (XtfHeaderProbe.InvalidHeader e) {
            return "HEADER_ERROR:" + e.getMessage();
        } catch (IOException e) {
            return "HEADER_IO:" + e.getMessage();
        }
    }

    /** Returns a test description of one event, never a persistence format. */
    @JSExport public static String next(boolean cancelled) {
        try {
            var event = reader.readNext(() -> cancelled).orElseThrow();
            return switch (event) {
                case TransferEvent.StartTransfer ignored -> "transfer";
                case TransferEvent.StartBasket b -> "basket:"+b.id().value();
                case TransferEvent.EndBasket b -> "end:"+b.id().value();
                case TransferEvent.EndTransfer ignored -> {
                    if (reader.readNext(CancellationToken.none()).isPresent()) throw new IllegalStateException();
                    yield "done";
                }
                case TransferEvent.ObjectEvent obj -> "object:"+obj.object().identity().tid().map(t->t.value()).orElse("")
                        +":"+describe(obj.object().data());
            };
        } catch (OperationCancelledException e) {
            return "cancelled";
        } catch (Xtf23Exception e) {
            return "error:" + e.reason() + ":" + e.line() + ":" + e.column();
        } catch (Xtf24Exception e) {
            return "error:" + e.reason() + ":" + e.line() + ":" + e.column();
        }
    }

    private static String describe(TransferValue value) {
        return switch (value) {
            case TransferValue.Text text -> text.value();
            case TransferValue.NumberValue n -> n.lexeme();
            case TransferValue.Reference ref -> "@"+ref.target().value();
            case TransferValue.Structured s -> s.values().values().stream().map(XtfEntryPoint::describe).toList().toString();
            case TransferValue.Repeated r -> r.values().stream().map(XtfEntryPoint::describe).toList().toString();
            default -> value.getClass().getSimpleName();
        };
    }

    @JSExport public static String resolveRoles() { return ProjectionSchema.RESOLVE_ROLES; }

    private static TransferPlan plan;

    @JSExport public static void finishImport() {
        projection = null;
        input = null;
        sources.clear();
        if (reader != null) { reader.close(); reader = null; }
    }

    @JSBody(params={"input"}, script="return input.length;")
    private static native int parameterCount(JSObject input);

    @JSBody(params={"input", "index", "part"}, script="return input[index][part];")
    private static native String part(JSObject input, int index, int part);

    private static Map<String,Object> parameters(JSObject input) {
        var values = new java.util.LinkedHashMap<String,Object>();
        for (int i = 0; i < parameterCount(input); i++) {
            String value = part(input,i,2);
            Object typed = switch (part(input,i,1)) {
                case "text" -> value;
                case "decimal" -> new java.math.BigDecimal(value);
                case "boolean" -> switch (value) {
                    case "true" -> Boolean.TRUE;
                    case "false" -> Boolean.FALSE;
                    default -> throw new IllegalArgumentException("Invalid boolean");
                };
                case "enumeration" -> new guru.interlis.explorer.Iql.EnumValue(value);
                case "date" -> java.time.LocalDate.parse(value);
                case "time" -> java.time.LocalTime.parse(value);
                case "datetime" -> java.time.LocalDateTime.parse(value);
                default -> throw new IllegalArgumentException("Invalid parameter type");
            };
            values.put(part(input,i,0),typed);
        }
        return values;
    }

    @JSExport public static String iql(String text, int caret, JSObject output, JSObject input) {
        try {
            if (caret == -2) {
                push(output, new String[]{Boolean.toString(guru.interlis.explorer.IqlBrowser.terminated(text))});
                for (var token : guru.interlis.explorer.Iql.highlights(text)) {
                    push(output, new String[]{token.kind().name(), "" + token.start(), "" + token.end()});
                }
            } else if (caret < 0) {
                guru.interlis.explorer.IqlBrowser.prepare(plan, text, parameters(input), row -> push(output, row));
            } else {
                var items = plan == null ? guru.interlis.explorer.Iql.complete(text, caret)
                        : guru.interlis.explorer.Iql.complete(plan, text, caret);
                for (var c : items) push(output, new String[]{c.text(), c.description(), "" + c.start(), "" + c.end()});
            }
            return "";
        } catch (guru.interlis.explorer.Iql.QueryException error) {
            for (var correction : error.corrections()) {
                push(output, new String[]{"correction", correction.title()});
                for (var edit : correction.edits()) {
                    push(output, new String[]{"edit", "" + edit.start(), "" + edit.end(), edit.replacement()});
                }
            }
            return error.code() + " [" + error.start() + ", " + error.end() + ") " + error.getMessage();
        } catch (RuntimeException error) {
            return error.toString();
        }
    }

    @JSExport public static void close() {
        plan = null;
        finishImport();
    }
}
