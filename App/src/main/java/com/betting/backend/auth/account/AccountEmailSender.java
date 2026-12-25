package com.betting.backend.auth.account;

import java.nio.charset.StandardCharsets;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

@Component
public class AccountEmailSender {

    private static final Logger log = LoggerFactory.getLogger(AccountEmailSender.class);

    private final JavaMailSender mailSender;
    private final AccountProperties properties;
    private final boolean mailEnabled;
    private final String from;

    public AccountEmailSender(JavaMailSender mailSender,
                              AccountProperties properties,
                              @Value("${app.mail.enabled:false}") boolean mailEnabled,
                              @Value("${app.mail.from:pryzmcompany@gmail.com}") String from) {
        this.mailSender = mailSender;
        this.properties = properties;
        this.mailEnabled = mailEnabled;
        this.from = from;
    }

    /** False when a link would go nowhere, so callers can say so instead of claiming it was sent. */
    public boolean isAvailable() {
        return mailEnabled || properties.isLogLinks();
    }

    public void sendPasswordReset(IssuedLink link) {
        send(link, "Reset your Pryzm password", "Reset password", "/reset-password",
                "Someone asked to reset the password for your Pryzm account. Your username is "
                        + link.username() + ".",
                "This link works once and expires in "
                        + properties.getPasswordResetLifetime().toMinutes()
                        + " minutes. If this wasn't you, ignore this email; "
                        + "your password has not changed.");
    }

    public void sendEmailVerification(IssuedLink link) {
        send(link, "Confirm your email for Pryzm", "Confirm email", "/verify-email",
                "Confirm that this address belongs to the Pryzm account "
                        + link.username() + ".",
                "This link works once and expires in "
                        + properties.getEmailVerificationLifetime().toHours()
                        + " hours. If you didn't create this account, ignore this email.");
    }

    private void send(IssuedLink link, String subject, String action, String path,
                      String intro, String outro) {
        // The token goes in the fragment, which browsers never send to servers,
        // so it stays out of access logs and Referer headers.
        String url = properties.getWebBaseUrl().replaceAll("/+$", "")
                + path + "#token=" + link.rawToken();
        if (!mailEnabled) {
            if (properties.isLogLinks()) {
                log.warn("Mail disabled; {} link for userId={}: {}", action, link.userId(), url);
            }
            return;
        }

        String text = intro + "\n\n" + action + ": " + url + "\n\n" + outro + "\n";
        String html = """
                <div style="font-family:Arial,sans-serif;max-width:480px;padding:24px;color:#1b1730">
                  <p style="font-size:16px;line-height:1.5">%s</p>
                  <p style="margin:24px 0"><a href="%s" style="background:#6A5AE0;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">%s</a></p>
                  <p style="font-size:13px;line-height:1.5;color:#666">%s</p>
                </div>
                """.formatted(HtmlUtils.htmlEscape(intro), HtmlUtils.htmlEscape(url),
                        action, HtmlUtils.htmlEscape(outro));
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(
                    message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(link.email());
            helper.setSubject(subject);
            helper.setText(text, html);
            mailSender.send(message);
        } catch (MessagingException exception) {
            throw new MailPreparationException("Could not prepare account email", exception);
        }
    }
}
