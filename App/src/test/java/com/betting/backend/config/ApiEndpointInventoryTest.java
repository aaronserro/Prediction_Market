package com.betting.backend.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.web.bind.annotation.RequestMethod.DELETE;
import static org.springframework.web.bind.annotation.RequestMethod.GET;
import static org.springframework.web.bind.annotation.RequestMethod.POST;
import static org.springframework.web.bind.annotation.RequestMethod.PUT;

import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;

import com.betting.backend.auth.AuthController;
import com.betting.backend.auth.account.AccountController;
import com.betting.backend.markets.MarketController;
import com.betting.backend.news.NewsController;
import com.betting.backend.positions.PositionController;
import com.betting.backend.trades.TradeController;
import com.betting.backend.user.UserController;
import com.betting.backend.wallet.Controller.FundRequestAdminController;
import com.betting.backend.wallet.Controller.FundRequestController;
import com.betting.backend.wallet.Controller.WalletController;

class ApiEndpointInventoryTest {

    enum Access {
        PUBLIC,
        WEB_CSRF_ONLY,
        USER_BEARER,
        ADMIN_BEARER
    }

    record EndpointSpec(RequestMethod method, String path, Access access) {}

    private static final Set<EndpointSpec> EXPECTED = Set.of(
            // Authentication: 10
            endpoint(GET, "/auth/csrf", Access.WEB_CSRF_ONLY),
            endpoint(GET, "/auth/me", Access.PUBLIC),
            endpoint(POST, "/auth/signup", Access.PUBLIC),
            endpoint(POST, "/auth/login", Access.PUBLIC),
            endpoint(POST, "/auth/logout", Access.PUBLIC),
            endpoint(POST, "/auth/forgot-password", Access.PUBLIC),
            endpoint(POST, "/auth/reset-password", Access.PUBLIC),
            endpoint(POST, "/auth/verify-email", Access.PUBLIC),
            endpoint(POST, "/auth/resend-verification", Access.USER_BEARER),
            endpoint(POST, "/auth/change-password", Access.USER_BEARER),

            // Markets and news: 10
            endpoint(POST, "/api/v1/admin/markets", Access.ADMIN_BEARER),
            endpoint(POST, "/api/v1/admin/markets/{marketId}/resolve", Access.ADMIN_BEARER),
            endpoint(PUT, "/api/v1/admin/markets/{marketId}", Access.ADMIN_BEARER),
            endpoint(GET, "/api/v1/markets", Access.PUBLIC),
            endpoint(GET, "/api/v1/markets/{id}", Access.PUBLIC),
            endpoint(GET, "/api/v1/markets/status/{status}", Access.PUBLIC),
            endpoint(GET, "/api/v1/markets/category/{category}", Access.PUBLIC),
            endpoint(GET, "/api/v1/markets/{marketId}/outcomes/{outcomeId}/price", Access.PUBLIC),
            endpoint(GET, "/api/v1/markets/{marketId}/outcomes/{outcomeId}/quote", Access.PUBLIC),
            endpoint(GET, "/api/v1/news/{category}", Access.PUBLIC),

            // Trading, positions, wallets, and fund requests: 11
            endpoint(POST, "/api/v1/trades/sell", Access.USER_BEARER),
            endpoint(POST, "/api/v1/trades/buy", Access.USER_BEARER),
            endpoint(GET, "/api/v1/trades/{marketId}", Access.USER_BEARER),
            endpoint(GET, "/api/v1/positions/me", Access.USER_BEARER),
            endpoint(GET, "/api/v1/users/{userId}/wallet", Access.USER_BEARER),
            endpoint(GET, "/api/v1/users/{userId}/wallet/transactions", Access.USER_BEARER),
            endpoint(POST, "/api/v1/users/{userId}/wallet/withdraw", Access.USER_BEARER),
            endpoint(POST, "/api/v1/users/{userId}/wallet/deposit", Access.ADMIN_BEARER),
            endpoint(POST, "/api/v1/users/{fromUserId}/wallet/transfer/{toUserId}", Access.USER_BEARER),
            endpoint(POST, "/api/v1/users/{userId}/wallet/fund-requests", Access.USER_BEARER),
            endpoint(GET, "/api/v1/users/{userId}/wallet/fund-requests", Access.USER_BEARER),

            // User and fund-request administration: 8
            endpoint(POST, "/api/v1/users", Access.ADMIN_BEARER),
            endpoint(GET, "/api/v1/users", Access.ADMIN_BEARER),
            endpoint(GET, "/api/v1/users/{userId}", Access.ADMIN_BEARER),
            endpoint(DELETE, "/api/v1/users/{userId}", Access.ADMIN_BEARER),
            endpoint(GET, "/api/v1/admin/fund-requests", Access.ADMIN_BEARER),
            endpoint(GET, "/api/v1/admin/users/{userId}/fund-requests/", Access.ADMIN_BEARER),
            endpoint(PUT, "/api/v1/admin/fund-requests/{requestId}/approve", Access.ADMIN_BEARER),
            endpoint(PUT, "/api/v1/admin/fund-requests/{requestId}/reject", Access.ADMIN_BEARER));

    @Test
    void controllerMappingsMatchReviewedMobileAccessInventory() {
        Set<EndpointSpec> discovered = discoverMappings(
                AuthController.class,
                AccountController.class,
                MarketController.class,
                NewsController.class,
                PositionController.class,
                TradeController.class,
                UserController.class,
                WalletController.class,
                FundRequestController.class,
                FundRequestAdminController.class);

        assertThat(discovered)
                .hasSize(39)
                .containsExactlyInAnyOrderElementsOf(EXPECTED);
    }

    private static EndpointSpec endpoint(RequestMethod method, String path, Access access) {
        return new EndpointSpec(method, path, access);
    }

    private static Set<EndpointSpec> discoverMappings(Class<?>... controllers) {
        Set<EndpointSpec> endpoints = new LinkedHashSet<>();
        for (Class<?> controller : controllers) {
            RequestMapping classMapping = AnnotatedElementUtils.findMergedAnnotation(
                    controller, RequestMapping.class);
            String classPath = singlePath(classMapping, controller.getName());

            for (Method method : controller.getDeclaredMethods()) {
                RequestMapping methodMapping = AnnotatedElementUtils.findMergedAnnotation(
                        method, RequestMapping.class);
                if (methodMapping == null) {
                    continue;
                }

                String path = joinPaths(classPath, singlePath(methodMapping, method.toString()));
                for (RequestMethod requestMethod : methodMapping.method()) {
                    endpoints.add(endpoint(requestMethod, path, classify(requestMethod, path)));
                }
            }
        }
        return endpoints;
    }

    private static String singlePath(RequestMapping mapping, String source) {
        if (mapping == null) {
            return "";
        }
        String[] paths = mapping.path().length > 0 ? mapping.path() : mapping.value();
        if (paths.length == 0) {
            return "";
        }
        if (paths.length != 1) {
            throw new IllegalStateException("Expected one mapping path on " + source
                    + " but found " + Arrays.toString(paths));
        }
        return paths[0];
    }

    private static String joinPaths(String classPath, String methodPath) {
        if (classPath.isEmpty()) {
            return methodPath;
        }
        if (methodPath.isEmpty()) {
            return classPath;
        }
        return classPath.endsWith("/") || methodPath.startsWith("/")
                ? classPath + methodPath
                : classPath + "/" + methodPath;
    }

    private static Access classify(RequestMethod method, String path) {
        if ("/auth/csrf".equals(path)) {
            return Access.WEB_CSRF_ONLY;
        }
        if ("/auth/resend-verification".equals(path) || "/auth/change-password".equals(path)) {
            return Access.USER_BEARER;
        }
        if (path.startsWith("/auth/")
                || (method == GET && (path.startsWith("/api/v1/markets")
                        || path.startsWith("/api/v1/news/")))) {
            return Access.PUBLIC;
        }
        if (path.startsWith("/api/v1/admin/")
                || "/api/v1/users".equals(path)
                || "/api/v1/users/{userId}".equals(path)
                || "/api/v1/users/{userId}/wallet/deposit".equals(path)) {
            return Access.ADMIN_BEARER;
        }
        return Access.USER_BEARER;
    }
}