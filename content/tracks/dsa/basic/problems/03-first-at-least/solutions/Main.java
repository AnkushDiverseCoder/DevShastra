import java.io.DataInputStream;
import java.io.IOException;

public class Main {
    public static void main(String[] args) throws IOException {
        FastReader in = new FastReader();
        int n = in.nextInt();
        int q = in.nextInt();
        long[] a = new long[n];
        for (int i = 0; i < n; i++) a[i] = in.nextLong();
        StringBuilder out = new StringBuilder();
        for (int j = 0; j < q; j++) {
            long x = in.nextLong();
            int lo = 0, hi = n; // first index in [lo, hi) with a[index] >= x; hi = n means none
            while (lo < hi) {
                int mid = (lo + hi) >>> 1;
                if (a[mid] >= x) hi = mid; else lo = mid + 1;
            }
            out.append(lo == n ? -1 : lo + 1).append('\n');
        }
        System.out.print(out);
    }

    static final class FastReader {
        private final DataInputStream in = new DataInputStream(System.in);
        private final byte[] buf = new byte[1 << 16];
        private int len, ptr;

        private int read() throws IOException {
            if (ptr == len) {
                len = in.read(buf, 0, buf.length);
                ptr = 0;
                if (len <= 0) return -1;
            }
            return buf[ptr++];
        }

        long nextLong() throws IOException {
            int c = read();
            while (c == ' ' || c == '\n' || c == '\r' || c == '\t') c = read();
            boolean neg = c == '-';
            if (neg) c = read();
            long v = 0;
            while (c >= '0' && c <= '9') {
                v = v * 10 + (c - '0');
                c = read();
            }
            return neg ? -v : v;
        }

        int nextInt() throws IOException {
            return (int) nextLong();
        }
    }
}
