package dev.devshastra.common;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketAddress;
import java.net.UnknownHostException;
import java.util.Hashtable;

import javax.naming.Context;
import javax.naming.NamingException;
import javax.naming.directory.Attribute;
import javax.naming.directory.InitialDirContext;
import javax.net.SocketFactory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Sockets for the PostgreSQL driver, set for every connection in {@code org/postgresql/driverconfig.properties}.
 * They connect as usual. Only when the system can't resolve the database host do they ask Docker's own DNS server
 * ({@code 127.0.0.11}, or {@code DEVSHASTRA_DNS_SERVER}) for exactly that name.
 * <p>
 * Why: on a server with Tailscale MagicDNS, Docker copies the host's search domain into every container, and the
 * system lookup then fails for a Dokploy database's name while Docker's DNS knows it (DEPLOY.md). The name is looked
 * up again for every new connection, so a database that restarts on a new address is found again. Same approach as
 * the ANKUSH ONE API.
 */
public final class DockerDnsSocketFactory extends SocketFactory {

    private static final Logger log = LoggerFactory.getLogger(DockerDnsSocketFactory.class);

    private static volatile boolean logged;

    public DockerDnsSocketFactory() {
    }

    @Override
    public Socket createSocket() {
        return new DnsSocket();
    }

    @Override
    public Socket createSocket(String host, int port) throws IOException {
        Socket s = new DnsSocket();
        s.connect(new InetSocketAddress(host, port));
        return s;
    }

    @Override
    public Socket createSocket(String host, int port, InetAddress localHost, int localPort) throws IOException {
        Socket s = new DnsSocket();
        s.bind(new InetSocketAddress(localHost, localPort));
        s.connect(new InetSocketAddress(host, port));
        return s;
    }

    @Override
    public Socket createSocket(InetAddress host, int port) throws IOException {
        return new Socket(host, port);
    }

    @Override
    public Socket createSocket(InetAddress address, int port, InetAddress localAddress, int localPort)
            throws IOException {
        return new Socket(address, port, localAddress, localPort);
    }

    /** A plain socket that resolves an address the system couldn't through Docker's DNS. */
    static final class DnsSocket extends Socket {

        private final String server;

        DnsSocket() {
            this(System.getenv().getOrDefault("DEVSHASTRA_DNS_SERVER", "127.0.0.11"));
        }

        DnsSocket(String server) {
            this.server = server;
        }

        @Override
        public void connect(SocketAddress endpoint, int timeout) throws IOException {
            if (endpoint instanceof InetSocketAddress a && a.isUnresolved()) {
                endpoint = new InetSocketAddress(dockerDns(a.getHostString(), server), a.getPort());
            }
            super.connect(endpoint, timeout);
        }
    }

    /**
     * The host's IPv4 address from the DNS server {@code server} ({@code host} or {@code host:port}), asked for
     * exactly this name, without search domains.
     */
    static InetAddress dockerDns(String host, String server) throws UnknownHostException {
        String name = host.endsWith(".") ? host.substring(0, host.length() - 1) : host;
        Hashtable<String, String> env = new Hashtable<>();
        env.put(Context.INITIAL_CONTEXT_FACTORY, "com.sun.jndi.dns.DnsContextFactory");
        env.put(Context.PROVIDER_URL, "dns://" + server);
        env.put("com.sun.jndi.dns.timeout.initial", "1000");
        env.put("com.sun.jndi.dns.timeout.retries", "2");
        try {
            InitialDirContext ctx = new InitialDirContext(env);
            try {
                Attribute a = ctx.getAttributes(name, new String[] {"A"}).get("A");
                if (a != null && a.size() > 0) {
                    // An IPv4 literal from the DNS answer: parsed, not looked up.
                    InetAddress ip = InetAddress.getByAddress(name,
                            InetAddress.getByName(a.get(0).toString()).getAddress());
                    if (!logged) {
                        logged = true;
                        log.info("Database host {} found through Docker's DNS ({}): {}", name, server,
                                ip.getHostAddress());
                    }
                    return ip;
                }
            } finally {
                ctx.close();
            }
        } catch (NamingException e) {
            // not known there either
        }
        throw new UnknownHostException(host + " (not found by the system, nor by Docker's DNS at " + server + ")");
    }
}
