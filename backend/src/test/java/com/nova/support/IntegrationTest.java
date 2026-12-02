package com.nova.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;

/**
 * Base for tests that run the whole application against nova_api_test (real PostgreSQL,
 * real triggers and grants, connected as nova_app). Each test creates its own users with
 * unique emails, so tests are independent and the database never needs cleaning.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(IntegrationTest.TestClockConfig.class)
public abstract class IntegrationTest {

    public static final String PASSWORD = "Secret123";

    @TestConfiguration
    static class TestClockConfig {
        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock();
        }

        @Bean
        @Primary
        CapturingEmailGateway capturingEmailGateway() {
            return new CapturingEmailGateway();
        }
    }

    /** Tokens returned by register/login/refresh. */
    public record Session(String accessToken, String refreshToken, String userId) {
    }

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected MutableClock clock;

    /** Every email the application sent (nothing reaches a real SMTP server in tests). */
    @Autowired
    protected CapturingEmailGateway mailbox;

    /** Connected as nova_app: only what the application itself is allowed to do. */
    @Autowired
    protected JdbcTemplate jdbc;

    @BeforeEach
    void resetTestDoubles() {
        clock.reset();
        mailbox.setDown(false);
    }

    protected static String uniqueEmail() {
        return "it-" + UUID.randomUUID().toString().substring(0, 12) + "@example.com";
    }

    protected ResultActions postJson(String path, String json) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    protected static String registerBody(String email, String password, String fullName) {
        return """
                {"email":"%s","password":"%s","fullName":"%s"}""".formatted(email, password, fullName);
    }

    protected static String loginBody(String email, String password) {
        return """
                {"email":"%s","password":"%s"}""".formatted(email, password);
    }

    protected static String refreshBody(String refreshToken) {
        return """
                {"refreshToken":"%s"}""".formatted(refreshToken);
    }

    protected Session register(String email) throws Exception {
        String body = postJson("/api/v1/auth/register", registerBody(email, PASSWORD, "Integration Test"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return session(body);
    }

    protected Session login(String email, String password) throws Exception {
        String body = postJson("/api/v1/auth/login", loginBody(email, password))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return session(body);
    }

    protected Session refresh(String refreshToken) throws Exception {
        String body = postJson("/api/v1/auth/refresh", refreshBody(refreshToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return session(body);
    }

    protected void setStatus(String email, String status) {
        jdbc.update("UPDATE nova.users SET status = ? WHERE email = ?", status, email);
    }

    private static Session session(String json) {
        return new Session(JsonPath.read(json, "$.accessToken"), JsonPath.read(json, "$.refreshToken"),
                JsonPath.read(json, "$.user.id"));
    }
}
