package com.betting.backend.auth.account;

import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Looks up accounts and sends links off the request thread. Password-reset
 * requests therefore take the same time whether or not the address exists, and
 * a slow mail server cannot stall signup.
 */
@Component
public class AccountEmailDispatcher implements DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(AccountEmailDispatcher.class);

    private final AccountService accounts;
    private final AccountEmailSender sender;
    private final ThreadPoolExecutor executor = new ThreadPoolExecutor(
            2, 2, 0L, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(200),
            runnable -> new Thread(runnable, "account-email"));

    public AccountEmailDispatcher(AccountService accounts, AccountEmailSender sender) {
        this.accounts = accounts;
        this.sender = sender;
    }

    public void requestPasswordReset(String email) {
        submit("password reset", () ->
                accounts.issuePasswordReset(email).ifPresent(sender::sendPasswordReset));
    }

    public void requestEmailVerification(Long userId) {
        submit("email verification", () ->
                accounts.issueEmailVerification(userId).ifPresent(sender::sendEmailVerification));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onSignupCompleted(SignupCompletedEvent event) {
        if (sender.isAvailable()) {
            requestEmailVerification(event.userId());
        }
    }

    private void submit(String description, Runnable task) {
        try {
            executor.execute(() -> {
                try {
                    task.run();
                } catch (RuntimeException exception) {
                    log.error("Could not send {} email", description, exception);
                }
            });
        } catch (RejectedExecutionException exception) {
            log.error("Dropped {} email: queue is full or shutting down", description);
        }
    }

    @Override
    public void destroy() throws InterruptedException {
        executor.shutdown();
        if (!executor.awaitTermination(10, TimeUnit.SECONDS)) {
            executor.shutdownNow();
        }
    }
}
