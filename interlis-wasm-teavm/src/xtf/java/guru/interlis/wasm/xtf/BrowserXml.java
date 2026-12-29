package guru.interlis.wasm.xtf;

import guru.interlis.xtf.XtfXmlParser;
import org.teavm.jso.JSBody;
import org.teavm.jso.JSObject;
import javax.xml.namespace.QName;
import javax.xml.stream.Location;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.util.StreamReaderDelegate;
import java.io.IOException;
import java.io.InputStream;

/** Private StAX subset consumed by the SDK readers. Only one input block is queued at a time. */
final class BrowserXml extends StreamReaderDelegate {
    private final InputStream input;
    private final JSObject parser;
    private final byte[] block = new byte[8192];
    private JSObject event;

    BrowserXml(InputStream input, int depth, int names) throws XMLStreamException {
        this.input = input;
        parser = create(depth, names);
        next();
    }

    @JSBody(params={"depth","names"}, script="return self.xtfParser(depth,names);")
    private static native JSObject create(int depth, int names);
    @JSBody(params={"parser","bytes","count"}, script="parser.feed(bytes,count);")
    private static native void feed(JSObject parser, byte[] bytes, int count);
    @JSBody(params="parser", script="return parser.take();")
    private static native JSObject take(JSObject parser);
    @JSBody(params={"object","key"}, script="return object[key] ?? null;")
    private static native String field(JSObject object, String key);
    @JSBody(params={"object","key"}, script="return object[key];")
    private static native int number(JSObject object, String key);
    @JSBody(params={"event","key","index"}, script="return event[key][index];")
    private static native JSObject item(JSObject event, String key, int index);

    @Override public int next() throws XMLStreamException {
        try {
            while ((event = take(parser)) == null) {
                int count = input.read(block, 0, block.length);
                feed(parser, block, count);
            }
        } catch (IOException failure) {
            throw new XMLStreamException(failure);
        }
        if (getEventType() == -2) throw new XtfXmlParser.LimitExceeded(getLocation());
        if (getEventType() < 0) throw new XMLStreamException(field(event,"error"), getLocation());
        return getEventType();
    }

    @Override public boolean isEndElement() { return getEventType() == END_ELEMENT; }
    @Override public boolean hasNext() { return getEventType() != END_DOCUMENT; }
    @Override public void close() { event = null; }
    @Override public int getEventType() { return number(event,"type"); }
    @Override public String getVersion() { return field(event,"version"); }
    @Override public String getCharacterEncodingScheme() { return field(event,"encoding"); }
    @Override public String getEncoding() { return "UTF-8"; }
    @Override public String getLocalName() { return field(event,"local"); }
    @Override public String getPrefix() { return field(event,"prefix"); }
    @Override public String getNamespaceURI() { return field(event,"uri"); }
    @Override public QName getName() { return name(event); }
    private static QName name(JSObject value) {
        return new QName(field(value,"uri"), field(value,"local"), field(value,"prefix"));
    }
    @Override public int getNamespaceCount() { return number(event,"nsCount"); }
    @Override public String getNamespacePrefix(int i) { return field(item(event,"ns",i),"prefix"); }
    @Override public String getNamespaceURI(int i) { return field(item(event,"ns",i),"uri"); }
    @Override public int getAttributeCount() { return number(event,"attrCount"); }
    @Override public QName getAttributeName(int i) { return name(item(event,"attrs",i)); }
    @Override public String getAttributePrefix(int i) { return field(item(event,"attrs",i),"prefix"); }
    @Override public String getAttributeLocalName(int i) { return field(item(event,"attrs",i),"local"); }
    @Override public String getAttributeValue(int i) { return field(item(event,"attrs",i),"value"); }
    @Override public String getAttributeValue(String ns, String local) {
        for (int i=0; i<getAttributeCount(); i++) {
            var name = getAttributeName(i);
            if (name.getLocalPart().equals(local) && name.getNamespaceURI().equals(ns == null ? "" : ns)) {
                return getAttributeValue(i);
            }
        }
        return null;
    }
    @Override public String getText() { return field(event,"text"); }
    @Override public int getTextLength() { return getText().length(); }
    @Override public int getTextStart() { return 0; }
    @Override public char[] getTextCharacters() { return getText().toCharArray(); }
    @Override public boolean isWhiteSpace() {
        var text = getText();
        for (int i=0; i<text.length(); i++) if (" \r\n\t".indexOf(text.charAt(i)) < 0) return false;
        return true;
    }
    @Override public String getPIData() { return getText(); }
    @Override public String getPITarget() { return field(event,"target"); }
    @Override public Location getLocation() { return new Position(number(event,"line"),number(event,"column")); }
    private record Position(int line, int column) implements Location {
        public int getLineNumber() { return line; }
        public int getColumnNumber() { return column; }
        public int getCharacterOffset() { return -1; }
        public String getPublicId() { return null; }
        public String getSystemId() { return null; }
    }
}
