package guru.interlis.wasm.xtf;

import guru.interlis.execution.CancellationToken;
import guru.interlis.transfer.TransferPlan;
import guru.interlis.transfer.TransferReader;
import guru.interlis.xtf.XtfHeaderProbe;
import guru.interlis.xtf23.Xtf23Reader;
import guru.interlis.xtf24.Xtf24Limits;
import guru.interlis.xtf24.Xtf24ReadProfile;
import guru.interlis.xtf24.Xtf24Reader;
import org.teavm.jso.JSObject;

import java.io.IOException;
import java.util.Objects;
import java.util.Optional;

/** Worker-local adapter for a single immutable Blob exposed by fileSource. */
public final class BrowserXtf {
    private final JSObject file;
    private final XtfHeaderProbe.Header header;

    /** Reads the header only. Propagates cancellation, invalid XML and file failures separately. */
    public BrowserXtf(JSObject file, CancellationToken token) throws IOException, XtfHeaderProbe.InvalidHeader {
        this.file = Objects.requireNonNull(file);
        header = XtfHeaderProbe.inspect(new BrowserFile(file), 4096, token, BrowserXml::new);
    }

    /** Ordered declarations for model resolution before the compiler gate. */
    public XtfHeaderProbe.Header header() {
        return header;
    }

    /** Restarts at byte zero. The caller owns the returned reader and must close it. */
    public TransferReader open(TransferPlan plan) {
        var stream = new BrowserFile(file);
        return switch (header.encoding()) {
            case XTF23 -> new Xtf23Reader(plan, stream, Optional.empty(), BrowserXml::new);
            case XTF24 -> new Xtf24Reader(plan, stream, Optional.empty(), Xtf24Limits.defaults(),
                    Xtf24ReadProfile.DMAV_1_1, BrowserXml::new);
        };
    }
}
