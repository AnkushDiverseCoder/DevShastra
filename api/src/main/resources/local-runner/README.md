# {{TITLE}}

Run your Java or C++ solution for this DevShastra problem on your own computer.

## What is here

- `Main.java` and `solution.cpp`: starting points that read the whole input. Write your solution in one of them.
- `tests/`: every test's input (`NN.in`), and the expected output of the examples (`NN.out`). Hidden tests' expected outputs stay on the site.
- `run.sh`: compiles your solution, runs every test, and prints a result line.

## Run it

You need bash and perl. macOS and Linux have both; on Windows, use Git Bash. You also need a JDK (17 or later) for Java, or g++ for C++.

```bash
bash run.sh java
bash run.sh cpp
```

The time limit is {{TIME_MS}} ms per test ({{JAVA_MS}} ms for Java, to allow for the JVM's start-up).

## Submit

`run.sh` prints a line starting with `DEVSHASTRA1:` and also saves it in `build/result.txt`. Paste it into **Submit a local run** on the problem page. The site checks your outputs against the hidden expected outputs.

The result line holds your code, each test's status and time, and a SHA-256 of each normalised output. It does not hold the outputs themselves.
