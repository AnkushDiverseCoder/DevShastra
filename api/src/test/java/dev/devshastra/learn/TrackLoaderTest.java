package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import dev.devshastra.learn.TrackBundle.TrackData;

class TrackLoaderTest {

    @TempDir
    Path root;

    private final TrackLoader loader = new TrackLoader();

    private static final String TRACK_YAML = """
            roadmap: |
              Learn things.
            levels:
              basic: { title: Basic, summary: Start here. }
              intermediate: { title: Intermediate, summary: Go on. }
              advanced: { title: Advanced, summary: Go deep. }
              interview: { title: Interview-ready, summary: Get ready. }
            """;

    private static final String LESSON = """
            ---
            title: First lesson
            summary: The first one.
            estimated_minutes: 10
            review: needs-human-review
            docs:
              - title: PostgreSQL SELECT
                url: https://www.postgresql.org/docs/current/sql-select.html
            ---
            ## TL;DR
            Hello.
            """;

    private static final String SET = """
            title: Warm-up
            items:
              - id: q-one
                type: mcq
                prompt: Pick b.
                options: [a, b]
                answer: 1
                explanation: Because.
                docs: https://www.postgresql.org/docs/current/sql-select.html
                review: needs-human-review
            """;

    private void write(String path, String text) throws IOException {
        Path p = root.resolve(path);
        Files.createDirectories(p.getParent());
        Files.writeString(p, text);
    }

    private void validTrack() throws IOException {
        write("tracks.yaml", "- slug: db\n  title: Databases\n");
        write("tracks/db/track.yaml", TRACK_YAML);
        write("tracks/db/basic/lessons/01-first.mdx", LESSON);
        write("tracks/db/basic/practice/01-warm-up.yaml", SET);
    }

    private static final String PROBLEM = """
            title: Doubler
            summary: Print twice the number.
            difficulty: easy
            review: needs-human-review
            statement: Read n and print 2n.
            input_format: One integer n.
            output_format: One integer.
            examples:
              - test: 1
                explanation: Two times two.
            hints: [one, two, three]
            approach: Multiply.
            complexity: {time: "O(1)", space: "O(1)"}
            docs:
              - title: Python input
                url: https://docs.python.org/3/library/functions.html#input
            """;

    private void validProblem(String dir) throws IOException {
        write(dir + "/problem.yaml", PROBLEM);
        for (int i = 1; i <= 5; i++) {
            write(String.format("%s/tests/%02d.in", dir, i), i + "\n");
            write(String.format("%s/tests/%02d.out", dir, i), (2 * i) + "  \r\n\n");
        }
        write(dir + "/solutions/Main.java", "class Main {}");
        write(dir + "/solutions/solution.py", "print(2 * int(input()))");
        write(dir + "/solutions/solution.js", "console.log(1)");
        write(dir + "/solutions/solution.cpp", "int main() {}");
    }

    @Test
    void loadsAProblemWithTestsAndSolutions() throws IOException {
        validTrack();
        validProblem("tracks/db/basic/problems/01-doubler");
        List<String> errors = new ArrayList<>();
        List<TrackData> tracks = loader.load(root, Set.of(), errors);
        assertThat(errors).isEmpty();
        TrackBundle.ProblemData p = tracks.getFirst().levels().getFirst().problems().getFirst();
        assertThat(p.problem().key()).isEqualTo("db/basic/doubler");
        assertThat(p.problem().timeMs()).isEqualTo(2000);
        assertThat(p.problem().examples().getFirst().output()).isEqualTo("2");
        assertThat(p.tests()).hasSize(5).first().satisfies(t -> assertThat(t.example()).isTrue());
        assertThat(p.tests().get(1).expected()).isEqualTo("4"); // normalised: no CRLF, spaces or blank lines
        assertThat(p.solutions()).containsOnlyKeys("java", "python", "javascript", "cpp");
    }

    @Test
    void reportsBrokenProblems() throws IOException {
        validTrack();
        String dir = "tracks/db/basic/problems/01-doubler";
        validProblem(dir);
        write(dir + "/problem.yaml", PROBLEM.replace("hints: [one, two, three]", "hints: [one]")
                .replace("- test: 1", "- test: 9").replace("difficulty: easy", "difficulty: brutal"));
        Files.delete(root.resolve(dir + "/solutions/solution.cpp"));
        Files.delete(root.resolve(dir + "/tests/03.out"));
        write("tracks/db/basic/problems/Bad Name/problem.yaml", PROBLEM);
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("exactly 3 hints")
                .contains("every example must name an existing test")
                .contains("difficulty must be easy, medium or hard")
                .contains("solution.cpp: a reference solution is required")
                .contains("03: needs both 03.in and 03.out")
                .contains("at least 5 tests")
                .contains("problem folders must be named like 01-problem-slug");
    }

    private static final String SQL_PROBLEM = PROBLEM.replace("input_format: One integer n.\n", "")
            .replace("difficulty: easy", "difficulty: easy\nkind: sql\nsql:\n  mode: query\n  columns: [n]");

    private void validSqlProblem(String dir) throws IOException {
        write(dir + "/problem.yaml", SQL_PROBLEM);
        write(dir + "/schema.sql", "CREATE TABLE t (n integer);\n");
        write(dir + "/starter.sql", "SELECT n FROM t\n");
        for (int i = 1; i <= 5; i++) {
            write(String.format("%s/tests/%02d.in", dir, i), "INSERT INTO t VALUES (" + i + ");\n");
            write(String.format("%s/tests/%02d.out", dir, i), (2 * i) + "\n");
        }
        write(dir + "/solutions/solution.sql", "SELECT 2 * n FROM t;");
    }

    @Test
    void loadsAnSqlProblem() throws IOException {
        validTrack();
        validSqlProblem("tracks/db/basic/problems/02-double-it");
        List<String> errors = new ArrayList<>();
        List<TrackData> tracks = loader.load(root, Set.of(), errors);
        assertThat(errors).isEmpty();
        Problem p = tracks.getFirst().levels().getFirst().problems().getFirst().problem();
        assertThat(p.kind()).isEqualTo("sql");
        assertThat(p.languages()).containsExactly("sql");
        assertThat(p.inputFormat()).isEmpty();
        assertThat(p.sql()).isEqualTo(new Problem.Sql("query", "CREATE TABLE t (n integer);", null, false, List.of("n")));
        assertThat(p.starter()).isEqualTo("SELECT n FROM t\n");
        assertThat(tracks.getFirst().levels().getFirst().problems().getFirst().solutions()).containsOnlyKeys("sql");
    }

    private static final String REST_PROBLEM = PROBLEM.replace("input_format: One integer n.\n", "")
            .replace("difficulty: easy", "difficulty: easy\nkind: rest\nrest:\n  start: /users");

    private void validRestProblem(String dir) throws IOException {
        write(dir + "/problem.yaml", REST_PROBLEM);
        for (int i = 1; i <= 5; i++) {
            write(String.format("%s/tests/%02d.in", dir, i), "{\"collections\": {\"users\": []}}\n");
            write(String.format("%s/tests/%02d.out", dir, i), "0\n");
        }
        write(dir + "/solutions/solution.py", "print(0)");
        write(dir + "/solutions/solution.js", "console.log(0)");
    }

    @Test
    void loadsARestProblem() throws IOException {
        validTrack();
        validRestProblem("tracks/db/basic/problems/02-count-users");
        List<String> errors = new ArrayList<>();
        List<TrackData> tracks = loader.load(root, Set.of(), errors);
        assertThat(errors).isEmpty();
        Problem p = tracks.getFirst().levels().getFirst().problems().getFirst().problem();
        assertThat(p.kind()).isEqualTo("rest");
        assertThat(p.languages()).containsExactly("javascript", "typescript", "python");
        assertThat(p.rest()).isEqualTo(new Problem.Rest("https://api.devshastra.test", "/users"));
        assertThat(tracks.getFirst().levels().getFirst().problems().getFirst().solutions()).containsOnlyKeys("javascript", "python");
    }

    private static String checkpointItem(String id, String type) {
        return """
                  - id: %s
                    type: %s
                    prompt: Pick b.
                    options: [a, b]
                    answer: 1
                    back: B.
                    explanation: Because.
                    docs: https://www.postgresql.org/docs/current/sql-select.html
                    review: needs-human-review
                """.formatted(id, type);
    }

    @Test
    void checksIamItemsWithTheEvaluator() throws IOException {
        validTrack();
        write("tracks/db/basic/practice/02-iam.yaml", """
                title: IAM
                items:
                  - id: iam-ok
                    type: mcq
                    prompt: Is it allowed?
                    options: [Allowed, Denied]
                    answer: 1
                    explanation: Nothing allows it.
                    docs: https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html
                    review: needs-human-review
                    iam:
                      request:
                        principal: "arn:aws:iam::111122223333:user/asha"
                        action: "s3:GetObject"
                        resource: "arn:aws:s3:::reports/a.csv"
                      identityPolicies: []
                  - id: iam-wrong
                    type: mcq
                    prompt: Is it allowed?
                    options: [Allowed, Denied]
                    answer: 0
                    explanation: Wrong on purpose.
                    docs: https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html
                    review: needs-human-review
                    iam:
                      request:
                        principal: "arn:aws:iam::111122223333:user/asha"
                        action: "s3:GetObject"
                        resource: "arn:aws:s3:::reports/a.csv"
                      identityPolicies: []
                """);
        List<String> errors = new ArrayList<>();
        List<TrackData> tracks = loader.load(root, Set.of(), errors);
        assertThat(errors).containsExactly(
                "tracks/db/basic/practice/02-iam.yaml › iam-wrong: the evaluator says Deny (no-identity-allow), but answer is 0");
        PracticeItem ok = tracks.getFirst().levels().getFirst().sets().get(1).items().getFirst();
        assertThat(ok.codeLang()).isEqualTo("json");
        assertThat(ok.code()).contains("\"identityPolicies\" : [ ]");
    }

    @Test
    void loadsTargetsAndRejectsUnknownTracks() throws IOException {
        validTrack();
        write("targets.yaml", """
                - slug: first-job
                  title: First job
                  tracks:
                    - track: db
                      upTo: intermediate
                      weight: 3
                - slug: broken
                  title: Broken
                  tracks:
                    - track: nope
                      upTo: basic
                      weight: 1
                    - track: db
                      upTo: expert
                      weight: 1
                """);
        List<String> errors = new ArrayList<>();
        List<TrackData> tracks = loader.load(root, Set.of(), errors);
        List<TrackBundle.TargetData> targets = loader.loadTargets(root, tracks, errors);
        assertThat(targets.getFirst().tracks()).containsExactly(new TrackBundle.TargetTrack("db", Level.INTERMEDIATE, 3));
        assertThat(errors).containsExactly("targets.yaml › broken › nope: no such track",
                "targets.yaml › broken › db: upTo must be basic, intermediate, advanced or interview");
    }

    @Test
    void loadsACheckpointAndRejectsBrokenOnes() throws IOException {
        validTrack();
        StringBuilder good = new StringBuilder("title: Basic checkpoint\nminutes: 20\nitems:\n");
        for (int n = 1; n <= 5; n++) {
            good.append(checkpointItem("cp-" + n, "mcq"));
        }
        write("tracks/db/basic/checkpoint.yaml", good.toString());
        List<String> errors = new ArrayList<>();
        var tracks = loader.load(root, Set.of(), errors);
        assertThat(errors).isEmpty();
        var cp = tracks.getFirst().levels().getFirst().checkpoint();
        assertThat(cp.title()).isEqualTo("Basic checkpoint");
        assertThat(cp.minutes()).isEqualTo(20);
        assertThat(cp.items()).hasSize(5);
        assertThat(tracks.getFirst().levels().get(1).checkpoint()).isNull();

        write("tracks/db/intermediate/checkpoint.yaml", "minutes: 0\nitems:\n" + checkpointItem("cp-1", "mcq")
                + checkpointItem("cp-card", "flashcard"));
        errors.clear();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("intermediate/checkpoint.yaml: title is required")
                .contains("minutes must be between 1 and 240")
                .contains("cp-1: item id is already used")
                .contains("cp-card: a checkpoint cannot have flashcards")
                .contains("a checkpoint needs 5 to 40 items");
    }

    @Test
    void reportsBrokenRestProblems() throws IOException {
        validTrack();
        String dir = "tracks/db/basic/problems/02-count-users";
        validRestProblem(dir);
        write(dir + "/problem.yaml", REST_PROBLEM.replace("  start: /users", "  start: users"));
        write(dir + "/tests/02.in", "[1, 2]\n");
        write(dir + "/tests/03.in", "{oops\n");
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("rest.start is the endpoint the starter code calls")
                .contains("tests/02.in: the sandbox data must be a JSON object")
                .contains("tests/03.in: the sandbox data is not valid JSON");
    }

    @Test
    void reportsBrokenSqlProblems() throws IOException {
        validTrack();
        String dir = "tracks/db/basic/problems/02-double-it";
        validSqlProblem(dir);
        write(dir + "/problem.yaml", SQL_PROBLEM.replace("mode: query", "mode: script").replace("columns: [n]", "columns: []"));
        Files.delete(root.resolve(dir + "/schema.sql"));
        validProblem("tracks/db/basic/problems/03-other");
        write("tracks/db/basic/problems/03-other/problem.yaml", PROBLEM.replace("difficulty: easy", "difficulty: easy\nkind: graphql"));
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("schema.sql: an SQL problem needs the schema")
                .contains("check.sql: a script-mode problem needs the query")
                .contains("sql.columns lists the result's column names")
                .contains("kind must be code, sql or rest");
    }

    @Test
    void loadsAValidTrack() throws IOException {
        validTrack();
        List<String> errors = new ArrayList<>();
        List<TrackData> tracks = loader.load(root, Set.of(), errors);
        assertThat(errors).isEmpty();
        assertThat(tracks).hasSize(1);
        TrackData t = tracks.getFirst();
        assertThat(t.passMark()).isEqualTo(70);
        assertThat(t.levels()).hasSize(4);
        assertThat(t.levels().getFirst().lessons().getFirst().bodyMdx()).startsWith("## TL;DR");
        assertThat(t.levels().getFirst().sets().getFirst().items()).hasSize(1);
    }

    @Test
    void reportsMissingPrerequisiteAndBadItems() throws IOException {
        validTrack();
        write("tracks/db/basic/lessons/02-second.mdx", LESSON.replace("review: needs-human-review",
                "review: needs-human-review\nprerequisites: [db/basic/nope]"));
        write("tracks/db/basic/practice/02-bad.yaml", """
                title: Bad
                items:
                  - id: q-one
                    type: mcq
                    prompt: Duplicate id and bad answer.
                    options: [a, b]
                    answer: 5
                    explanation: x
                    docs: https://www.postgresql.org/docs/current/
                    review: verified
                  - id: q-blank
                    type: fill_blank
                    prompt: No blanks here.
                    blanks: [[x]]
                    explanation: x
                    docs: http://insecure.example
                    review: maybe
                """);
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("prerequisite 'db/basic/nope' does not exist")
                .contains("item id is already used")
                .contains("answer must be the 0-based index")
                .contains("fill_blank prompt needs at least one ___")
                .contains("docs must be an https link")
                .contains("review must be");
    }

    @Test
    void requiresAllFourLevelsAndKnownFolders() throws IOException {
        validTrack();
        write("tracks/db/track.yaml", "roadmap: x\nlevels:\n  basic: { title: Basic, summary: s }\n");
        write("tracks/db/expert/lessons/01-x.mdx", LESSON);
        write("tracks/stray/track.yaml", TRACK_YAML);
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("levels.intermediate: every level needs a title and a summary")
                .contains("expert/: folder must be a level")
                .contains("tracks/stray/: folder is not listed in tracks.yaml");
    }

    @Test
    void checksLessonIdAndLibraryTopic() throws IOException {
        validTrack();
        write("tracks/db/basic/lessons/01-first.mdx", LESSON.replace("title: First lesson",
                "id: db/basic/other\ntitle: First lesson\ntopic: java-core/nope"));
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of("java-core/data-types"), errors);
        assertThat(String.join("\n", errors))
                .contains("id must be 'db/basic/first'")
                .contains("library topic 'java-core/nope' does not exist");
    }

    @Test
    void splitsFrontMatter() {
        assertThat(TrackLoader.splitFrontMatter("---\na: 1\n---\nbody")).containsExactly("a: 1", "body");
        assertThat(TrackLoader.splitFrontMatter("no front matter")).isNull();
    }
}
