package guru.interlis.wasm.xtf;

import java.io.IOException;
import java.io.InputStream;
import org.teavm.jso.JSBody;
import org.teavm.jso.JSObject;

/** Pulls bounded slices from a worker-owned Blob. Offsets remain exact above 2 GiB. */
final class BrowserFile extends InputStream {
    private final JSObject file;
    private double offset;

    BrowserFile(JSObject file) { this.file = file; }

    @JSBody(params={"file","offset","length"}, script="return file.read(offset,length);")
    private static native byte[] slice(JSObject file, double offset, int length);

    @Override public int read(byte[] target, int start, int length) throws IOException {
        if (length == 0) return 0;
        byte[] bytes = slice(file, offset, length);
        if (bytes == null) throw new IOException("Cannot read file slice");
        if (bytes.length == 0) return -1;
        System.arraycopy(bytes, 0, target, start, bytes.length);
        offset += bytes.length;
        return bytes.length;
    }
    @Override public int read() throws IOException {
        byte[] one = new byte[1];
        return read(one,0,1) < 0 ? -1 : one[0] & 255;
    }
}
