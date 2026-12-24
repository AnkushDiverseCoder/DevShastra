package dev.devshastra.content;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import dev.devshastra.config.DevShastraProperties;

/**
 * On the very first start (empty database) the content folder is imported. On later starts only
 * sections, topics, projects and entries that are new in the folder are added: what is stored, and
 * edited through the admin console, is the source of truth and is never overwritten automatically.
 */
@Component
@Order(10)
public class SeedOnStartup implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SeedOnStartup.class);

    private final ContentImporter importer;
    private final boolean enabled;

    public SeedOnStartup(ContentImporter importer, DevShastraProperties props) {
        this.importer = importer;
        this.enabled = props.content().seedIfEmpty();
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            return;
        }
        try {
            if (importer.databaseIsEmpty()) {
                importer.replaceAllFromFolder();
            } else {
                importer.addNewFromFolder();
            }
        } catch (ContentValidationException e) {
            log.error("The content folder is invalid, nothing was imported:\n  - {}", String.join("\n  - ", e.errors()));
        } catch (RuntimeException e) {
            log.error("Content import failed: {}", e.getMessage(), e);
        }
    }
}
