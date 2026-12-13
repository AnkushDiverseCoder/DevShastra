package dev.devshastra.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayOutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.UnknownHostException;
import java.util.Arrays;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Runs against a tiny fake DNS server on localhost that knows one name. */
class DockerDnsSocketFactoryTest {

    private static final String KNOWN = "devshastra-test-db-x1y2z3";

    private DatagramSocket dns;
    private Thread dnsThread;

    @BeforeEach
    void startDns() throws Exception {
        dns = new DatagramSocket(0, InetAddress.getLoopbackAddress());
        dnsThread = Thread.ofVirtual().start(() -> {
            byte[] buf = new byte[512];
            while (!dns.isClosed()) {
                try {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    dns.receive(p);
                    byte[] reply = answer(Arrays.copyOf(buf, p.getLength()));
                    dns.send(new DatagramPacket(reply, reply.length, p.getSocketAddress()));
                } catch (Exception e) {
                    return;
                }
            }
        });
    }

    @AfterEach
    void stopDns() throws Exception {
        dns.close();
        dnsThread.join(2000);
    }

    private String server() {
        return "127.0.0.1:" + dns.getLocalPort();
    }

    @Test
    void findsANameThatOnlyTheDockerDnsKnows() throws Exception {
        InetAddress ip = DockerDnsSocketFactory.dockerDns(KNOWN, server());
        assertThat(ip.getHostAddress()).isEqualTo("127.0.0.1");
        assertThat(ip.getHostName()).isEqualTo(KNOWN);
    }

    @Test
    void ignoresATrailingDot() throws Exception {
        assertThat(DockerDnsSocketFactory.dockerDns(KNOWN + ".", server()).getHostAddress()).isEqualTo("127.0.0.1");
    }

    @Test
    void anUnknownNameIsStillUnknown() {
        assertThatThrownBy(() -> DockerDnsSocketFactory.dockerDns("no-such-db-q9", server()))
                .isInstanceOf(UnknownHostException.class)
                .hasMessageContaining("no-such-db-q9");
    }

    @Test
    void connectsToAHostTheSystemCannotResolve() throws Exception {
        try (ServerSocket db = new ServerSocket(0, 1, InetAddress.getLoopbackAddress());
                Socket s = new DockerDnsSocketFactory.DnsSocket(server())) {
            InetSocketAddress unresolved = new InetSocketAddress(KNOWN, db.getLocalPort());
            assertThat(unresolved.isUnresolved()).isTrue();
            s.connect(unresolved, 2000);
            assertThat(s.isConnected()).isTrue();
            assertThat(s.getInetAddress().getHostAddress()).isEqualTo("127.0.0.1");
        }
    }

    /** A DNS reply: 127.0.0.1 for an A query for {@link #KNOWN}, otherwise NXDOMAIN. */
    private static byte[] answer(byte[] q) {
        int pos = 12;
        StringBuilder name = new StringBuilder();
        while (q[pos] != 0) {
            int len = q[pos];
            if (name.length() > 0) {
                name.append('.');
            }
            name.append(new String(q, pos + 1, len, java.nio.charset.StandardCharsets.US_ASCII));
            pos += len + 1;
        }
        int qEnd = pos + 5; // zero byte, type, class
        int type = ((q[pos + 1] & 0xff) << 8) | (q[pos + 2] & 0xff);
        boolean hit = name.toString().equalsIgnoreCase(KNOWN) && type == 1;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(q[0]);
        out.write(q[1]);
        out.write(0x81); // response, recursion desired
        out.write(hit ? 0x80 : 0x83); // recursion available; NXDOMAIN when unknown
        out.writeBytes(new byte[] {0, 1, 0, (byte) (hit ? 1 : 0), 0, 0, 0, 0});
        out.write(q, 12, qEnd - 12);
        if (hit) {
            out.writeBytes(new byte[] {(byte) 0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 127, 0, 0, 1});
        }
        return out.toByteArray();
    }
}
