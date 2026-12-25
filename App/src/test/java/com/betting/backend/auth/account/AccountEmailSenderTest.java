package com.betting.backend.auth.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;

class AccountEmailSenderTest {

    private final JavaMailSender mail = mock(JavaMailSender.class);
    private final AccountProperties properties = new AccountProperties();
    private final IssuedLink link =
            new IssuedLink(7L, "<b>alice</b>", "alice@example.com", "raw-token");

    @Test
    void resetEmailCarriesFragmentTokenAndEscapesUsername() throws Exception {
        MimeMessage message = new MimeMessage((Session) null);
        when(mail.createMimeMessage()).thenReturn(message);
        properties.setWebBaseUrl("https://pryzm.ca/");

        new AccountEmailSender(mail, properties, true, "no-reply@pryzm.ca")
                .sendPasswordReset(link);

        verify(mail).send(message);
        message.saveChanges();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        message.writeTo(out);
        // Undo quoted-printable soft breaks and escaped equals signs.
        String raw = out.toString(StandardCharsets.UTF_8)
                .replace("=\r\n", "").replace("=3D", "=");
        assertThat(message.getAllRecipients()[0]).hasToString("alice@example.com");
        assertThat(raw).contains("https://pryzm.ca/reset-password#token=raw-token");
        assertThat(raw).contains("&lt;b&gt;alice&lt;/b&gt;");
    }

    @Test
    void disabledMailSendsNothingAndReportsUnavailable() {
        AccountEmailSender sender = new AccountEmailSender(mail, properties, false, "x@pryzm.ca");

        sender.sendEmailVerification(link);

        assertThat(sender.isAvailable()).isFalse();
        verifyNoInteractions(mail);
    }
}
