package dev.devshastra.catalog;

import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "question")
public class Question {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "question_seq")
    @SequenceGenerator(name = "question_seq", sequenceName = "question_seq", allocationSize = 50)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "topic_id", nullable = false)
    private Topic topic;

    @Column(name = "qkey", nullable = false)
    private String key;

    @Column(nullable = false)
    private int position;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Level level;

    @Enumerated(EnumType.STRING)
    @Column(name = "qtype", nullable = false)
    private QuestionType type;

    @Column(nullable = false)
    private String question;

    @Column(name = "short_answer", nullable = false)
    private String shortAnswer;

    @Column(nullable = false)
    private String answer;

    @Column(nullable = false)
    private String code = "";

    @Column(name = "code_lang", nullable = false)
    private String codeLang = "";

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "follow_ups", nullable = false)
    private List<String> followUps = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    private List<String> mistakes = new ArrayList<>();

    @Column(name = "docs_url", nullable = false)
    private String docsUrl;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    private List<String> tags = new ArrayList<>();

    @Version
    private long version;

    protected Question() {
    }

    public Question(Topic topic) {
        this.topic = topic;
    }

    public Long getId() { return id; }
    public Topic getTopic() { return topic; }
    public String getKey() { return key; }
    public int getPosition() { return position; }
    public Level getLevel() { return level; }
    public QuestionType getType() { return type; }
    public String getQuestion() { return question; }
    public String getShortAnswer() { return shortAnswer; }
    public String getAnswer() { return answer; }
    public String getCode() { return code; }
    public String getCodeLang() { return codeLang; }
    public List<String> getFollowUps() { return followUps; }
    public List<String> getMistakes() { return mistakes; }
    public String getDocsUrl() { return docsUrl; }
    public List<String> getTags() { return tags; }
    public long getVersion() { return version; }

    public void setKey(String key) { this.key = key; }
    public void setPosition(int position) { this.position = position; }
    public void setLevel(Level level) { this.level = level; }
    public void setType(QuestionType type) { this.type = type; }
    public void setQuestion(String question) { this.question = question; }
    public void setShortAnswer(String shortAnswer) { this.shortAnswer = shortAnswer; }
    public void setAnswer(String answer) { this.answer = answer; }
    public void setCode(String code) { this.code = code; }
    public void setCodeLang(String codeLang) { this.codeLang = codeLang; }
    public void setDocsUrl(String docsUrl) { this.docsUrl = docsUrl; }

    public void setFollowUps(List<String> followUps) {
        this.followUps = new ArrayList<>(followUps);
    }

    public void setMistakes(List<String> mistakes) {
        this.mistakes = new ArrayList<>(mistakes);
    }

    public void setTags(List<String> tags) {
        this.tags = new ArrayList<>(tags);
    }
}
