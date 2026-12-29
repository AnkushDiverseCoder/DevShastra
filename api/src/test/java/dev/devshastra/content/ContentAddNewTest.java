package dev.devshastra.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Starts after the first one add library content that is new in the folder and leave the rest alone. */
@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/devshastra_test}",
        "devshastra.content.seed-if-empty=false",
        "devshastra.web.site-url=http://localhost:3000",
        "devshastra.web.internal-url=http://localhost:9",
})
class ContentAddNewTest {

    private static final Path ROOT = tempDir();

    @DynamicPropertySource
    static void contentDir(DynamicPropertyRegistry registry) {
        registry.add("devshastra.content.dir", ROOT::toString);
    }

    @Autowired
    ContentImporter importer;
    @Autowired
    JdbcClient jdbc;

    @BeforeEach
    void setUp() throws IOException {
        cleanUp();
        write("sections.yaml", "- slug: add-new\n  title: Add new\n");
        write("tracks.yaml", "[]\n");
        topic("01-one", "One");
    }

    @AfterEach
    void cleanUp() throws IOException {
        jdbc.sql("delete from topic where section_id in (select id from section where slug like 'add-new%')").update();
        jdbc.sql("delete from section where slug like 'add-new%'").update();
        jdbc.sql("delete from entry where slug like 'add-new%'").update();
        jdbc.sql("delete from content_seen where content_key like '%:add-new%' or content_key like 'entry:compare/add-new%'")
                .update();
        try (var files = Files.walk(ROOT)) {
            for (Path p : files.sorted(java.util.Comparator.reverseOrder()).toList()) {
                if (!p.equals(ROOT)) {
                    Files.delete(p);
                }
            }
        }
    }

    @Test
    void addsOnlyWhatIsNewAndKeepsAdminEdits() throws IOException {
        assertThat(importer.addNewFromFolder().added()).containsExactly("section:add-new", "topic:add-new/one");
        assertThat(importer.addNewFromFolder().added()).isEmpty();

        jdbc.sql("update topic set title = 'Edited by an admin' where slug = 'one'").update();
        topic("01-one", "Changed in git");
        topic("02-two", "Two");
        entry();
        assertThat(importer.addNewFromFolder().added())
                .containsExactly("topic:add-new/two", "entry:compare/add-new-entry");
        assertThat(jdbc.sql("""
                select t.title || ' ' || t.status from topic t join section s on s.id = t.section_id
                where s.slug = 'add-new' order by t.position""").query(String.class).list())
                .containsExactly("Edited by an admin PUBLISHED", "Two PUBLISHED");
    }

    @Test
    void aDeletedOrRenamedPageDoesNotComeBack() throws IOException {
        topic("02-two", "Two");
        importer.addNewFromFolder();
        jdbc.sql("delete from topic where slug = 'one'").update();
        jdbc.sql("update topic set slug = 'two-renamed' where slug = 'two'").update();
        assertThat(importer.addNewFromFolder().added()).isEmpty();

        // The section was renamed: its new topics wait instead of recreating it.
        jdbc.sql("update section set slug = 'add-new-renamed' where slug = 'add-new'").update();
        topic("03-three", "Three");
        assertThat(importer.addNewFromFolder().added()).isEmpty();
    }

    @Test
    void aNewSectionTakesItsPlaceBetweenStoredOnes() throws IOException {
        write("sections.yaml", section("add-new") + section("add-new-b"));
        importer.addNewFromFolder();
        write("sections.yaml", section("add-new") + section("add-new-x") + section("add-new-y") + section("add-new-b"));
        assertThat(importer.addNewFromFolder().added()).containsExactly("section:add-new-x", "section:add-new-y");
        assertThat(jdbc.sql("select slug from section where slug like 'add-new%' order by position").query(String.class).list())
                .containsExactly("add-new", "add-new-x", "add-new-y", "add-new-b");
    }

    @Test
    void contentStoredBeforeThisRuleCountsAsSeen() {
        importer.addNewFromFolder();
        jdbc.sql("delete from content_seen where content_key like '%:add-new%'").update();
        assertThat(importer.addNewFromFolder().added()).isEmpty();
        jdbc.sql("delete from topic where slug = 'one'").update();
        assertThat(importer.addNewFromFolder().added()).isEmpty();
    }

    @Test
    void anUnquotedNullInAListIsRejected() throws IOException {
        write("add-new/01-one/meta.yaml", "title: One\nsummary: A summary.\ntags: [null, strings]\n");
        assertThatThrownBy(importer::addNewFromFolder).isInstanceOfSatisfying(ContentValidationException.class,
                e -> assertThat(e.errors()).singleElement().asString().contains("tags"));
        write("add-new/01-one/meta.yaml", "title: One\nsummary: A summary.\ntags: [\"null\", strings]\n");
        assertThat(importer.addNewFromFolder().added()).contains("topic:add-new/one");
    }

    private static String section(String slug) {
        return "- slug: " + slug + "\n  title: " + slug + "\n";
    }

    private static void topic(String folder, String title) throws IOException {
        write("add-new/" + folder + "/meta.yaml", "title: " + title + "\nsummary: A summary.\n");
        write("add-new/" + folder + "/lesson.mdx", "Hello.\n");
    }

    private static void entry() throws IOException {
        write("library/compare/add-new-entry/entry.yaml", "title: Entry\nsummary: A summary.\n");
        write("library/compare/add-new-entry/body.mdx", "Hello.\n");
    }

    private static void write(String file, String text) throws IOException {
        Path p = ROOT.resolve(file);
        Files.createDirectories(p.getParent());
        Files.writeString(p, text);
    }

    private static Path tempDir() {
        try {
            Path dir = Files.createTempDirectory("content-add-new");
            dir.toFile().deleteOnExit();
            return dir;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
