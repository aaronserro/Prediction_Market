package com.betting.backend.news;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.lang.reflect.Method;

import org.junit.jupiter.api.Test;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import com.betting.backend.config.GlobalExceptionHandler;

class NewsUpstreamTest {

    @Test
    void clientSendsCredentialInHeaderAndReturnsSuccessfulResponse() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NewsClient client = new NewsClient(builder, "test-secret");
        server.expect(requestTo("https://newsapi.org/v2/top-headlines?category=business&country=us"))
                .andExpect(header("X-Api-Key", "test-secret"))
                .andRespond(withSuccess(
                        "{\"status\":\"ok\",\"totalResults\":0,\"articles\":[]}",
                        MediaType.APPLICATION_JSON));

        NewsResponseDTO response = client.fetchFromExternalApi("business");

        assertThat(response.status()).isEqualTo("ok");
        server.verify();
    }

    @Test
    void missingCredentialFailsWithoutMakingARequest() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NewsClient client = new NewsClient(builder, "  ");

        assertThatThrownBy(() -> client.fetchFromExternalApi("business"))
                .isInstanceOf(NewsUpstreamUnavailableException.class)
                .hasMessage("News is temporarily unavailable");
        server.verify();
    }

    @Test
    void upstreamFailureDoesNotExposeCredential() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NewsClient client = new NewsClient(builder, "never-expose-this");
        server.expect(requestTo("https://newsapi.org/v2/top-headlines?category=business&country=us"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        assertThatThrownBy(() -> client.fetchFromExternalApi("business"))
                .isInstanceOf(NewsUpstreamUnavailableException.class)
                .hasMessage("News is temporarily unavailable")
                .message().doesNotContain("never-expose-this");
        server.verify();
    }

    @Test
    void serviceCachesOnlySuccessfulResponses() throws Exception {
        Method method = NewsService.class.getMethod("getTopHeadlines", NewsCategory.class);
        Cacheable cacheable = method.getAnnotation(Cacheable.class);

        assertThat(cacheable).isNotNull();
        assertThat(cacheable.value()).containsExactly("newsCacheV2");
        assertThat(cacheable.unless()).isEqualTo("#result == null || #result.status() != 'ok'");
    }

    @Test
    void upstreamFailureMapsToRetryableNoStoreResponse() {
        var response = new GlobalExceptionHandler()
                .newsUpstreamUnavailable(new NewsUpstreamUnavailableException());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(response.getHeaders().getFirst("Retry-After")).isEqualTo("60");
        assertThat(response.getBody()).containsEntry("code", "NEWS_UPSTREAM_UNAVAILABLE");
        assertThat(response.getBody()).containsEntry("message", "News is temporarily unavailable");
    }
}