import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../lib/theme.jsx";
import { ChangePassword, EmailVerification } from "./AccountSecurity.jsx";
import { AnimatedGroup } from "../components/motionComponents/AnimatedGroup.jsx";
import { Page, PageHeader, Segmented, card } from "../components/ui.jsx";

function Section({ title, children }) {
  return (
    <section className={`${card} overflow-hidden`}>
      <div className="px-6 py-[18px] border-b border-bd">
        <h2 className="m-0 text-[17px] font-[750] tracking-[-0.02em]">{title}</h2>
      </div>
      <div className="px-6">{children}</div>
    </section>
  );
}

function Row({ label, description, children }) {
  return (
    <div className="flex items-center justify-between gap-6 py-4 border-b border-bd last:border-b-0">
      <div className="min-w-0">
        <div className="text-[14.5px] font-[550]">{label}</div>
        {description && <div className="text-[13px] text-mu mt-0.5">{description}</div>}
      </div>
      {children}
    </div>
  );
}

function ReadOnly({ label, value }) {
  return (
    <div>
      <div className="text-[13px] text-tx2 font-medium mb-[7px]">{label}</div>
      <div className="h-[46px] px-3.5 rounded-none bg-sf2 border border-bd flex items-center text-[14.5px] truncate">{value}</div>
    </div>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <Page className="!max-w-[880px]">
      <AnimatedGroup preset="scale" className="flex flex-col gap-5">
      <PageHeader title="Settings" subtitle="Manage your account, appearance and security" />

      <Section title="Profile">
        <div className="py-5 grid gap-4 sm:grid-cols-2">
          <ReadOnly label="Username" value={user.username} />
          {user.email && <ReadOnly label="Email" value={user.email} />}
        </div>
      </Section>

      <Section title="Appearance">
        <Row label="Theme" description="Light is the default. Your choice is saved on this device.">
          <Segmented
            options={["Light", "Dark"]}
            value={theme === "dark" ? "Dark" : "Light"}
            onChange={(v) => setTheme(v.toLowerCase())}
          />
        </Row>
      </Section>

      <Section title="Security">
        <EmailVerification />
        <ChangePassword />
      </Section>

      </AnimatedGroup>
    </Page>
  );
}
