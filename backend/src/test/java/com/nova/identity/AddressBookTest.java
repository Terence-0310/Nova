package com.nova.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;
import com.nova.identity.application.AddressBookService;
import com.nova.support.IntegrationTest;

class AddressBookTest extends IntegrationTest {

    private static final String BOOK = "/api/v1/users/me/addresses";

    private String email;
    private Session owner;

    @BeforeEach
    void newOwner() throws Exception {
        email = uniqueEmail();
        owner = register(email);
    }

    // ------------------------------------------------------------------ create / read

    @Test
    void firstAddressBecomesDefaultAndFieldsAreTrimmed() throws Exception {
        call(owner, post(BOOK), """
                {"label":"  Nhà  ","recipientName":"  Nguyễn Văn A ","recipientPhone":" 0901234567 ",
                 "province":" Thành phố Hồ Chí Minh ","ward":" Phường Bến Thành ","addressLine":" 12 Lê Lợi "}""")
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", org.hamcrest.Matchers.matchesPattern("^/api/v1/users/me/addresses/\\d+$")))
                .andExpect(jsonPath("$.isDefault").value(true))
                .andExpect(jsonPath("$.label").value("Nhà"))
                .andExpect(jsonPath("$.recipientName").value("Nguyễn Văn A"))
                .andExpect(jsonPath("$.recipientPhone").value("0901234567"))
                .andExpect(jsonPath("$.province").value("Thành phố Hồ Chí Minh"))
                .andExpect(jsonPath("$.ward").value("Phường Bến Thành"))
                .andExpect(jsonPath("$.addressLine").value("12 Lê Lợi"))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.updatedAt").isNotEmpty());
    }

    @Test
    void blankLabelIsStoredAsNull() throws Exception {
        call(owner, post(BOOK), body("   ", null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.label").doesNotExist());
    }

    @Test
    void laterAddressIsNotDefaultUnlessRequested() throws Exception {
        long first = add(owner, "Nhà", null);
        long second = add(owner, "Công ty", null);

        assertDefaultIs(owner, first);
        assertThat(isDefault(owner, second)).isFalse();
    }

    @Test
    void requestingDefaultOnCreateMovesTheDefault() throws Exception {
        long first = add(owner, "Nhà", null);
        long second = add(owner, "Công ty", true);

        assertDefaultIs(owner, second);
        assertThat(isDefault(owner, first)).isFalse();
    }

    @Test
    void listShowsTheDefaultFirstThenNewest() throws Exception {
        long home = add(owner, "Nhà", null);
        long office = add(owner, "Công ty", null);
        long parents = add(owner, "Nhà bố mẹ", null);

        call(owner, get(BOOK), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].id").value(home))
                .andExpect(jsonPath("$[1].id").value(parents))
                .andExpect(jsonPath("$[2].id").value(office));
    }

    @Test
    void emptyBookIsAnEmptyList() throws Exception {
        call(owner, get(BOOK), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    // ------------------------------------------------------------------ update / default

    @Test
    void updateReplacesTheContentButKeepsTheDefaultFlag() throws Exception {
        long id = add(owner, "Nhà", null);

        call(owner, put(BOOK + "/" + id), """
                {"label":"Nhà mới","recipientName":"Trần B","recipientPhone":"+84987654321",
                 "province":"Thành phố Hà Nội","ward":"Phường Hoàn Kiếm","addressLine":"1 Tràng Tiền","isDefault":false}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value("Nhà mới"))
                .andExpect(jsonPath("$.recipientPhone").value("+84987654321"))
                .andExpect(jsonPath("$.province").value("Thành phố Hà Nội"))
                .andExpect(jsonPath("$.isDefault").value(true));   // isDefault is not part of an update
    }

    @Test
    void makeDefaultSwitchesAndIsIdempotent() throws Exception {
        long first = add(owner, "Nhà", null);
        long second = add(owner, "Công ty", null);

        call(owner, post(BOOK + "/" + second + "/default"), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDefault").value(true));
        call(owner, post(BOOK + "/" + second + "/default"), null).andExpect(status().isOk());

        assertDefaultIs(owner, second);
        assertThat(isDefault(owner, first)).isFalse();
    }

    // ------------------------------------------------------------------ delete

    @Test
    void deletingTheDefaultPromotesTheNewestRemainingAddress() throws Exception {
        long home = add(owner, "Nhà", null);
        add(owner, "Công ty", null);
        long newest = add(owner, "Nhà bố mẹ", null);

        call(owner, delete(BOOK + "/" + home), null).andExpect(status().isNoContent());

        assertDefaultIs(owner, newest);
        call(owner, get(BOOK + "/" + home), null).andExpect(status().isNotFound());
        call(owner, get(BOOK), null).andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void deletingANonDefaultAddressKeepsTheDefault() throws Exception {
        long home = add(owner, "Nhà", null);
        long office = add(owner, "Công ty", null);

        call(owner, delete(BOOK + "/" + office), null).andExpect(status().isNoContent());

        assertDefaultIs(owner, home);
    }

    @Test
    void deleteIsSoftAndASecondDeleteIsNotFound() throws Exception {
        long id = add(owner, "Nhà", null);

        call(owner, delete(BOOK + "/" + id), null).andExpect(status().isNoContent());
        call(owner, delete(BOOK + "/" + id), null)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // the row is kept (orders may still be reading their own snapshot), only hidden
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NOT NULL AND NOT is_default FROM nova.addresses WHERE id = ?",
                Boolean.class, id)).isTrue();
    }

    @Test
    void deletingTheLastAddressLeavesAnEmptyBookAndTheNextOneIsDefaultAgain() throws Exception {
        long only = add(owner, "Nhà", null);
        call(owner, delete(BOOK + "/" + only), null).andExpect(status().isNoContent());

        long fresh = add(owner, "Nhà mới", null);

        assertDefaultIs(owner, fresh);
    }

    // ------------------------------------------------------------------ limit

    @Test
    void bookHoldsAtMostTenAddresses() throws Exception {
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < AddressBookService.MAX_ACTIVE_ADDRESSES; i++) {
            ids.add(add(owner, "Địa chỉ " + i, null));
        }

        call(owner, post(BOOK), body("Thứ 11", null))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("ADDRESS_LIMIT_REACHED"))
                .andExpect(jsonPath("$.limit").value(10));

        call(owner, delete(BOOK + "/" + ids.get(3)), null).andExpect(status().isNoContent());
        call(owner, post(BOOK), body("Thứ 11", null)).andExpect(status().isCreated());
    }

    // ------------------------------------------------------------------ isolation (BR: own data only)

    @Test
    void anotherUsersAddressIsInvisibleAndUntouchable() throws Exception {
        long victimAddress = add(owner, "Nhà", null);
        Session intruder = register(uniqueEmail());

        call(intruder, get(BOOK + "/" + victimAddress), null).andExpect(status().isNotFound());
        call(intruder, put(BOOK + "/" + victimAddress), body("Hacked", null)).andExpect(status().isNotFound());
        call(intruder, post(BOOK + "/" + victimAddress + "/default"), null).andExpect(status().isNotFound());
        call(intruder, delete(BOOK + "/" + victimAddress), null).andExpect(status().isNotFound());
        call(intruder, get(BOOK), null).andExpect(jsonPath("$.length()").value(0));

        call(owner, get(BOOK + "/" + victimAddress), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value("Nhà"))
                .andExpect(jsonPath("$.isDefault").value(true));
    }

    @Test
    void addressBookRequiresAnAccessToken() throws Exception {
        mvc.perform(get(BOOK)).andExpect(status().isUnauthorized());
        mvc.perform(post(BOOK).contentType(MediaType.APPLICATION_JSON).content(body("Nhà", null)))
                .andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------------ validation

    @Test
    void reportsEveryInvalidField() throws Exception {
        call(owner, post(BOOK), """
                {"label":"%s","recipientName":" ","recipientPhone":"09-123","province":"","ward":null,"addressLine":""}"""
                .formatted("x".repeat(41)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors[*].field", containsInAnyOrder(
                        "label", "recipientName", "recipientPhone", "province", "ward", "addressLine")));
    }

    @Test
    void nonNumericIdIsABadRequest() throws Exception {
        call(owner, get(BOOK + "/abc"), null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }

    // ------------------------------------------------------------------ concurrency

    @Test
    void concurrentDefaultSwitchesLeaveExactlyOneDefault() throws Exception {
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            ids.add(add(owner, "Địa chỉ " + i, null));
        }

        List<Integer> statuses = runConcurrently(ids.stream()
                .map(id -> (Callable<Integer>) () -> call(owner, post(BOOK + "/" + id + "/default"), null)
                        .andReturn().getResponse().getStatus())
                .toList());

        assertThat(statuses).containsOnly(200);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM nova.addresses a JOIN nova.users u ON u.id = a.user_id
                 WHERE u.email = ? AND a.is_default AND a.deleted_at IS NULL""", Integer.class, email)).isEqualTo(1);
    }

    @Test
    void concurrentCreatesNeverExceedTheLimit() throws Exception {
        for (int i = 0; i < 7; i++) {
            add(owner, "Địa chỉ " + i, null);
        }

        List<Integer> statuses = runConcurrently(java.util.stream.IntStream.range(0, 8)
                .mapToObj(i -> (Callable<Integer>) () -> call(owner, post(BOOK), body("Song song " + i, true))
                        .andReturn().getResponse().getStatus())
                .toList());

        assertThat(statuses.stream().filter(s -> s == 201)).hasSize(3);
        assertThat(statuses.stream().filter(s -> s == 422)).hasSize(5);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FILTER (WHERE a.deleted_at IS NULL) = 10
                   AND count(*) FILTER (WHERE a.is_default AND a.deleted_at IS NULL) = 1
                  FROM nova.addresses a JOIN nova.users u ON u.id = a.user_id WHERE u.email = ?""",
                Boolean.class, email)).isTrue();
    }

    // ------------------------------------------------------------------ helpers

    private ResultActions call(Session session, MockHttpServletRequestBuilder request, String json) throws Exception {
        request.header("Authorization", "Bearer " + session.accessToken());
        if (json != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(json);
        }
        return mvc.perform(request);
    }

    private static String body(String label, Boolean isDefault) {
        return """
                {"label":"%s","recipientName":"Người Nhận","recipientPhone":"0901234567",
                 "province":"Thành phố Hồ Chí Minh","ward":"Phường Sài Gòn","addressLine":"1 Nguyễn Huệ"%s}"""
                .formatted(label, isDefault == null ? "" : ",\"isDefault\":" + isDefault);
    }

    private long add(Session session, String label, Boolean isDefault) throws Exception {
        String json = call(session, post(BOOK), body(label, isDefault))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(json, "$.id")).longValue();
    }

    private boolean isDefault(Session session, long id) throws Exception {
        String json = call(session, get(BOOK + "/" + id), null)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.isDefault");
    }

    /** Exactly one default in the book, and it is {@code expectedId}. */
    private void assertDefaultIs(Session session, long expectedId) throws Exception {
        String json = call(session, get(BOOK), null).andReturn().getResponse().getContentAsString();
        List<Number> defaults = JsonPath.read(json, "$[?(@.isDefault == true)].id");
        assertThat(defaults).hasSize(1);
        assertThat(defaults.get(0).longValue()).isEqualTo(expectedId);
    }

    private static <T> List<T> runConcurrently(List<Callable<T>> tasks) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        try {
            List<Future<T>> futures = pool.invokeAll(tasks);
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get());
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }
}
