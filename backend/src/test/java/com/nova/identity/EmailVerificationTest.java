package com.nova.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import com.nova.common.mail.EmailMessage;
import com.nova.support.IntegrationTest;

class EmailVerificationTest extends IntegrationTest {

    private static final String SEND = "/api/v1/users/me/email-verification";
    private static final String CONFIRM = SEND + "/confirm";

    private String email;
    private Session session;

    @BeforeEach
    void newAccount() throws Exception {
        email = uniqueEmail();
        session = register(email);
    }

    // ------------------------------------------------------------------ the email

    @Test
    void registrationSendsOneEmailWithASixDigitCode() {
        List<EmailMessage> sent = mailbox.sentTo(email);

        assertThat(sent).hasSize(1);
        EmailMessage message = sent.getFirst();
        String code = mailbox.latestCode(email);
        assertThat(code).matches("\\d{6}");
        assertThat(message.subject()).isEqualTo("Mã xác thực email Nova");
        assertThat(message.text()).contains(code).contains("15 phút");
        assertThat(message.html()).contains(code).contains("Integration Test");
    }

    @Test
    void htmlEmailEscapesTheUsersName() throws Exception {
        String hostile = uniqueEmail();
        postJson("/api/v1/auth/register", registerBody(hostile, PASSWORD, "<img src=x onerror=alert(1)>"))
                .andExpect(status().isCreated());

        String html = mailbox.sentTo(hostile).getFirst().html();
        assertThat(html).doesNotContain("<img src=x").contains("&lt;img src=x onerror=alert(1)&gt;");
    }

    @Test
    void onlyAKeyedHashOfTheCodeIsStored() {
        String code = mailbox.latestCode(email);

        String storedHex = jdbc.queryForObject("""
                SELECT encode(t.token_hash, 'hex') FROM nova.account_tokens t JOIN nova.users u ON u.id = t.user_id
                 WHERE u.email = ? AND t.purpose = 'EMAIL_VERIFICATION'""", String.class, email);
        String plainSha256 = jdbc.queryForObject("SELECT encode(sha256(convert_to(?, 'UTF8')), 'hex')", String.class, code);
        assertThat(storedHex).hasSize(64).doesNotContain(code).isNotEqualTo(plainSha256);
    }

    @Test
    void smtpOutageDoesNotBreakRegistration() throws Exception {
        mailbox.setDown(true);
        String unlucky = uniqueEmail();

        postJson("/api/v1/auth/register", registerBody(unlucky, PASSWORD, "Unlucky"))
                .andExpect(status().isCreated());

        assertThat(mailbox.sentTo(unlucky)).isEmpty();
        // the code exists; the user simply asks for a new one once the cooldown has passed
        mailbox.setDown(false);
        clock.advance(Duration.ofSeconds(61));
        Session unluckySession = login(unlucky, PASSWORD);
        call(unluckySession, SEND, null).andExpect(status().isAccepted());
        assertThat(mailbox.sentTo(unlucky)).hasSize(1);
    }

    // ------------------------------------------------------------------ confirm

    @Test
    void rightCodeVerifiesTheEmailAndActivatesTheAccount() throws Exception {
        call(session, CONFIRM, codeBody(mailbox.latestCode(email)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emailVerified").value(true))
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + session.accessToken()))
                .andExpect(jsonPath("$.emailVerified").value(true))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
        assertThat(jdbc.queryForObject("""
                SELECT u.email_verified_at IS NOT NULL AND t.consumed_at IS NOT NULL
                  FROM nova.users u JOIN nova.account_tokens t ON t.user_id = u.id WHERE u.email = ?""",
                Boolean.class, email)).isTrue();
    }

    @Test
    void codeWithSurroundingSpacesIsAccepted() throws Exception {
        call(session, CONFIRM, codeBody("  " + mailbox.latestCode(email) + " ")).andExpect(status().isOk());
    }

    @Test
    void verifiedAccountCannotConfirmOrRequestAgain() throws Exception {
        String code = mailbox.latestCode(email);
        call(session, CONFIRM, codeBody(code)).andExpect(status().isOk());

        call(session, CONFIRM, codeBody(code))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_VERIFIED"));
        clock.advance(Duration.ofMinutes(2));
        call(session, SEND, null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_VERIFIED"));
    }

    @Test
    void wrongCodesCountDownAndTheFifthBurnsTheCode() throws Exception {
        String right = mailbox.latestCode(email);
        String wrong = right.equals("000000") ? "111111" : "000000";

        for (int remaining = 4; remaining >= 0; remaining--) {
            call(session, CONFIRM, codeBody(wrong))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("VERIFICATION_CODE_INVALID"))
                    .andExpect(jsonPath("$.remainingAttempts").value(remaining));
        }

        call(session, CONFIRM, codeBody(right))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("VERIFICATION_CODE_EXPIRED"));
    }

    @Test
    void codeExpiresAfterFifteenMinutes() throws Exception {
        String code = mailbox.latestCode(email);

        clock.advance(Duration.ofMinutes(15).plusSeconds(1));

        call(session, CONFIRM, codeBody(code))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("VERIFICATION_CODE_EXPIRED"));
    }

    @Test
    void aNewCodeRetiresThePreviousOne() throws Exception {
        String first = mailbox.latestCode(email);
        clock.advance(Duration.ofSeconds(61));
        call(session, SEND, null).andExpect(status().isAccepted());
        String second = mailbox.latestCode(email);
        org.junit.jupiter.api.Assumptions.assumeFalse(first.equals(second), "same digits drawn twice (1 in 10^6)");

        call(session, CONFIRM, codeBody(first))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("VERIFICATION_CODE_INVALID"));
        call(session, CONFIRM, codeBody(second)).andExpect(status().isOk());
    }

    @Test
    void codeFormatIsValidated() throws Exception {
        call(session, CONFIRM, codeBody("12ab56"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors[*].field", containsInAnyOrder("code")));
        call(session, CONFIRM, "{}").andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------------ resend / rate limit

    @Test
    void resendRightAfterRegistrationIsRateLimited() throws Exception {
        call(session, SEND, null)
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "60"))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.retryAfterSeconds").value(60));

        clock.advance(Duration.ofSeconds(60));

        call(session, SEND, null)
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.sentTo").value(email.charAt(0) + "***@example.com"))
                .andExpect(jsonPath("$.expiresAt").isNotEmpty())
                .andExpect(jsonPath("$.resendAvailableAt").isNotEmpty());
        assertThat(mailbox.sentTo(email)).hasSize(2);
    }

    @Test
    void atMostFiveCodesPerHour() throws Exception {
        for (int i = 0; i < 4; i++) {            // registration sent #1, these are #2..#5
            clock.advance(Duration.ofSeconds(61));
            call(session, SEND, null).andExpect(status().isAccepted());
        }

        clock.advance(Duration.ofSeconds(61));
        String body = call(session, SEND, null)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andReturn().getResponse().getContentAsString();
        int retryAfter = com.jayway.jsonpath.JsonPath.read(body, "$.retryAfterSeconds");
        assertThat(retryAfter).isBetween(3600 - 5 * 61, 3600 - 5 * 61 + 1);   // until the first code leaves the window

        clock.advance(Duration.ofSeconds(retryAfter));
        call(session, SEND, null).andExpect(status().isAccepted());
        assertThat(mailbox.sentTo(email)).hasSize(6);
    }

    @Test
    void demoCustomerAlreadyVerifiedGetsConflict() throws Exception {
        // the API test database has no seed: create a verified user through the flow itself
        call(session, CONFIRM, codeBody(mailbox.latestCode(email))).andExpect(status().isOk());
        Session again = login(email, PASSWORD);

        call(again, SEND, null).andExpect(status().isConflict());
    }

    @Test
    void endpointsRequireAnAccessToken() throws Exception {
        mvc.perform(post(SEND)).andExpect(status().isUnauthorized());
        mvc.perform(post(CONFIRM).contentType(MediaType.APPLICATION_JSON).content(codeBody("123456")))
                .andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------------ concurrency

    @Test
    void parallelResendsSendExactlyOneCode() throws Exception {
        clock.advance(Duration.ofSeconds(61));

        List<Integer> statuses = runConcurrently(IntStream.range(0, 6)
                .mapToObj(i -> (Callable<Integer>) () -> call(session, SEND, null).andReturn().getResponse().getStatus())
                .toList());

        assertThat(statuses.stream().filter(s -> s == 202)).hasSize(1);
        assertThat(statuses.stream().filter(s -> s == 429)).hasSize(5);
        assertThat(mailbox.sentTo(email)).hasSize(2);
    }

    @Test
    void parallelGuessesNeverExceedTheAttemptLimit() throws Exception {
        String wrong = mailbox.latestCode(email).equals("000000") ? "111111" : "000000";

        List<Integer> statuses = runConcurrently(IntStream.range(0, 10)
                .mapToObj(i -> (Callable<Integer>) () -> call(session, CONFIRM, codeBody(wrong))
                        .andReturn().getResponse().getContentAsString().contains("VERIFICATION_CODE_INVALID") ? 1 : 0)
                .toList());

        assertThat(statuses.stream().mapToInt(Integer::intValue).sum()).isEqualTo(5);   // the other 5 saw EXPIRED
        assertThat(jdbc.queryForObject("""
                SELECT t.failed_attempts FROM nova.account_tokens t JOIN nova.users u ON u.id = t.user_id
                 WHERE u.email = ?""", Integer.class, email)).isEqualTo(5);
    }

    // ------------------------------------------------------------------ helpers

    private ResultActions call(Session caller, String path, String json) throws Exception {
        var request = post(path).header("Authorization", "Bearer " + caller.accessToken());
        if (json != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(json);
        }
        return mvc.perform(request);
    }

    private static String codeBody(String code) {
        return "{\"code\":\"" + code + "\"}";
    }

    private static <T> List<T> runConcurrently(List<Callable<T>> tasks) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        try {
            List<T> results = new ArrayList<>();
            for (Future<T> future : pool.invokeAll(tasks)) {
                results.add(future.get());
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }
}
