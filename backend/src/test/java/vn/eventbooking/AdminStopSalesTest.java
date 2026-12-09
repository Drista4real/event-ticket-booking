package vn.eventbooking;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminStopSalesTest extends AdminEventsFixture {
    private static final String REASON = "Workshop trùng";
    @Autowired TransactionTemplate transactions;

    @Test
    void rejectsInvalidReasonsAndUnauthorizedOrOutOfScopeRequests() throws Exception {
        when(decoder.decode("expired")).thenThrow(new BadJwtException("Jwt expired"));
        mvc.perform(stopRequest(event, REASON)).andExpect(status().isUnauthorized());
        stop(event, "expired", REASON).andExpect(status().isUnauthorized());
        stop(event, "mai", REASON).andExpect(status().isForbidden());
        stop(event, "lan", REASON).andExpect(status().isForbidden());

        for (String id : List.of(draft, internal.toString(), demo.toString(), UUID.randomUUID().toString(), "partial-code")) {
            stop(id, "admin", REASON).andExpect(status().isNotFound());
        }

        for (String body : List.of("", "{}", "null", "[]", "{\"reason\":null}", "{\"reason\":123}",
                "{\"reason\":\"\"}", "{\"reason\":\" \\t\\n \"}", "{\"reason\":\"\\u00a0\"}",
                "{\"reason\":\"Lý do\",\"adminSubject\":\"" + secondAdmin + "\"}")) {
            mvc.perform(stopRequest(event, REASON).header("Authorization", bearer("admin"))
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("reason"));
        }
        assertThat(stopCount()).isZero();
        catalog().andExpect(status().isOk()).andExpect(jsonPath("$.sessions.length()").value(2));
    }

    @Test
    void repeatsTheFirstDecisionAfterTheResponseIsLostOrAnotherAdminRetries() throws Exception {
        String original = stop(event, "admin", "  " + REASON + "  ").andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.eventId").value(event))
                .andExpect(jsonPath("$.adminSubject").value(admin.toString()))
                .andExpect(jsonPath("$.stoppedAt").value(NOW.toString()))
                .andExpect(jsonPath("$.reason").value(REASON)).andReturn().getResponse().getContentAsString();

        when(clock.instant()).thenReturn(NOW.plusSeconds(35));
        stop(event, "second-admin", "Lý do khác").andExpect(status().isOk())
                .andExpect(content().json(original, JsonCompareMode.STRICT));
        session("admin-new-session", admin);
        read(ADMIN_EVENTS + "/" + event, "admin-new-session").andExpect(status().isOk())
                .andExpect(jsonPath("$.saleStatus").value("STOPPED"))
                .andExpect(jsonPath("$.stop.adminSubject").value(admin.toString()))
                .andExpect(jsonPath("$.stop.stoppedAt").value(NOW.toString()))
                .andExpect(jsonPath("$.stop.reason").value(REASON));
        read(ADMIN_EVENTS + "/" + event, "lan").andExpect(status().isForbidden());
        assertThat(stopCount()).isOne();
    }

    @Test
    void twoAdminsConfirmingTogetherCreateOneDecision() throws Exception {
        var start = new CyclicBarrier(2);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var first = workers.submit(() -> stopAtBarrier(start, "admin", "Lý do của admin thứ nhất"));
            var second = workers.submit(() -> stopAtBarrier(start, "second-admin", "Lý do của admin thứ hai"));
            var a = first.get(15, TimeUnit.SECONDS);
            var b = second.get(15, TimeUnit.SECONDS);
            assertThat(List.of(a.getStatus(), b.getStatus())).containsExactlyInAnyOrder(200, 201);
            assertThat(b.getContentAsString()).isEqualTo(a.getContentAsString());
            boolean firstWon = a.getStatus() == 201;
            read(ADMIN_EVENTS + "/" + event, "admin")
                    .andExpect(jsonPath("$.stop.adminSubject").value((firstWon ? admin : secondAdmin).toString()))
                    .andExpect(jsonPath("$.stop.reason").value(firstWon ? "Lý do của admin thứ nhất" : "Lý do của admin thứ hai"));
        }
        assertThat(stopCount()).isOne();
    }

    @Test
    void rollbackDiscardsTheDecisionAndLeavesSalesOpen() throws Exception {
        transactions.executeWithoutResult(transaction -> {
            try {
                stop(event, "admin", REASON).andExpect(status().isCreated());
                assertThat(stopCount()).isOne();
                transaction.setRollbackOnly();
            } catch (Exception failure) {
                throw new IllegalStateException(failure);
            }
        });

        assertThat(stopCount()).isZero();
        mvc.perform(get(PUBLIC + "/" + event)).andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions.length()").value(2));
        requestHold(earlySession, seat("A01"), "minh").andExpect(status().isCreated());

        Instant retryAt = NOW.plusSeconds(1);
        when(clock.instant()).thenReturn(retryAt);
        stop(event, "second-admin", "Quyết định mới").andExpect(status().isCreated())
                .andExpect(jsonPath("$.stoppedAt").value(retryAt.toString()));
    }

    private MockHttpServletResponse stopAtBarrier(CyclicBarrier start, String token, String reason) throws Exception {
        start.await(8, TimeUnit.SECONDS);
        return stop(event, token, reason).andReturn().getResponse();
    }
}
