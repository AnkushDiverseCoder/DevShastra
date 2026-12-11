import java.io.DataInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

public class Main {
    public static void main(String[] args) throws IOException {
        FastReader in = new FastReader();
        int n = in.nextInt();
        long k = in.nextLong();
        Map<Long, Integer> seen = new HashMap<>();
        long pairs = 0; // up to n*(n-1)/2, which does not fit in an int
        for (int i = 0; i < n; i++) {
            long x = in.nextLong();
            pairs += seen.getOrDefault(k - x, 0);
            seen.merge(x, 1, Integer::sum);
        }
        System.out.println(pairs);
    }

    /** Reads whitespace-separated integers from stdin quickly. */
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
