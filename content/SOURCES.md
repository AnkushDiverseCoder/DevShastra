# Where the facts come from

Every lesson, question and library entry is written for DevShastra in our own words. Nothing is copied
from other sites. Each fact is checked against an official source, and each answer links to one.

## What counts as an official source

| Topic | Official sources used |
|---|---|
| Java language and JVM | Java Language Specification and JVM Specification (docs.oracle.com/javase/specs), Java SE API docs, JDK tool man pages, HotSpot guides (docs.oracle.com/en/java/javase) |
| JDK changes and internals | JEPs (openjdk.org/jeps), the OpenJDK source code on github.com/openjdk (pinned to a release tag), the OpenJDK wiki |
| Frameworks and tools | The project's own docs: Spring (docs.spring.io), Hibernate (docs.jboss.org), GraalVM (graalvm.org), PostgreSQL (postgresql.org), Redis (redis.io), Kubernetes (kubernetes.io), JMH (github.com/openjdk/jmh) |
| Protocols | RFCs (rfc-editor.org) |

Blogs, Stack Overflow, tutorials and AI answers are not sources. They can point to where to look, but the
fact must then be confirmed in an official source.

## How facts are checked

- **Behaviour you can run** (output, sizes, flag values, error messages) is run on JDK 21 before it is
  written down. When it depends on the platform (for example the default thread stack size), the answer
  says so.
- **Implementation details** that the API docs do not promise (for example `HashMap`'s treeify
  thresholds) are checked in the OpenJDK source and say that they are implementation details.
- **Links** are opened and checked by page title, not only by status code: docs.oracle.com answers
  a wrong address with its home page and status 200.
- **Design numbers** in system design breakdowns are stated as assumptions for the exercise, not as
  figures from a real company.

## Last full audit

2026-12-10: 86 unique links across all topics, library entries and projects. All are official sources and
open the intended page. Fixed in that audit: two `HashMap` wordings (when a bucket becomes a tree and when
it turns back into a list), OpenJDK source links added for the `HashMap` and `ArrayList` internals, the
OpenJDK wiki link moved to its current address, and the URL shortener's capacity inputs labelled as
assumptions.
