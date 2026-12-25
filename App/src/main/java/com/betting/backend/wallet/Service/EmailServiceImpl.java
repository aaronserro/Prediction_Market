package com.betting.backend.wallet.Service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

@Service
public class EmailServiceImpl implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailServiceImpl.class);

    private final JavaMailSender mailSender;
    private final boolean mailEnabled;
    private final String from;

    public EmailServiceImpl(JavaMailSender mailSender,
                            @Value("${app.mail.enabled:true}") boolean mailEnabled,
                            @Value("${app.mail.from:pryzmcompany@gmail.com}") String from) {
        this.mailSender = mailSender;
        this.mailEnabled = mailEnabled;
        this.from = from;
    }

    @Override
    public void sendFundRequestEmail(String userIdentifier, Long amountCents, String reason) {
        if (!mailEnabled) {
            log.info("Email disabled (app.mail.enabled=false); skipping fund request email for {} amountCents={} reason={}",
                userIdentifier, amountCents, reason);
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(from);
            helper.setTo("pryzmcompany@gmail.com");
            helper.setSubject("📥 New Fund Request Submitted");

            String amountDollars = String.format("%.2f", amountCents / 100.0);

            String htmlContent = """
                <div style="font-family: Arial, sans-serif; padding: 20px;">

                    <div style="background: linear-gradient(135deg,#6A5AE0,#8F7AE5);
                                padding: 15px;
                                border-radius: 10px;
                                color: white;
                                text-align: center;
                                font-size: 20px;">
                        <strong>New Fund Request</strong>
                    </div>

                    <div style="margin-top: 20px; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
                        <p style="font-size: 16px; margin: 0;">
                            <strong>User:</strong> %s
                        </p>
                        <p style="font-size: 16px; margin: 0;">
                            <strong>Requested Amount:</strong> $%s
                        </p>
                        <p style="font-size: 16px; margin: 0;">
                            <strong>Reason:</strong> %s
                        </p>
                    </div>

                    <p style="color: #555; font-size: 14px; margin-top: 20px;">
                        This is an automated notification from the Pryzm Wallet System.
                    </p>

                </div>
            """.formatted(userIdentifier, amountDollars, HtmlUtils.htmlEscape(reason == null ? "" : reason));

            helper.setText(htmlContent, true); // Enable HTML

            mailSender.send(message);

        } catch (MessagingException e) {
            throw new RuntimeException("Failed to send email", e);
        }
    }
}
