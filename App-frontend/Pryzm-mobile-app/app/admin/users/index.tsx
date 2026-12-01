import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ErrorBox, Field, inputStyle } from "../../../src/components/forms";
import { ApiFailure, Button, Card, Chips, EmptyState, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { apiErrorMessage } from "../../../src/services/api/client";
import { mergePage } from "../../../src/services/api/mobileData";
import { adminService } from "../../../src/services/api/adminService";
import { useStore } from "../../../src/store/AppStore";
import type { UserCreateRequest, UserResponse, UserRole } from "../../../src/types/api";

const ROLES: UserRole[] = ["ROLE_USER", "ROLE_ADMIN"];
const EMPTY_PAGE = { page: 0, size: 20, totalElements: 0, hasNext: false };

export default function AdminUsers() {
  const { c } = useStore();
  const [users, setUsers] = useState<UserResponse[]>([]);
  const [page, setPage] = useState(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [role, setRole] = useState<UserRole>("ROLE_USER");
  const [mfaCode, setMfaCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadUsers = useCallback(async (pageNumber = 0, refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setListError(null);
    try {
      const result = await adminService.users({ page: pageNumber, size: 20 });
      setUsers((current) => mergePage(current, result));
      setPage({ page: result.page, size: result.size, totalElements: result.totalElements, hasNext: result.hasNext });
    } catch (reason) {
      setListError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => { void loadUsers(); }, 0);
    return () => clearTimeout(timeout);
  }, [loadUsers]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) =>
      user.username.toLowerCase().includes(query)
      || user.email.toLowerCase().includes(query)
      || user.roles.some((userRole) => userRole.toLowerCase().includes(query))
      || (user.accountEnabled ? "active" : "deactivated").includes(query),
    );
  }, [search, users]);

  const validateForm = (): string | null => {
    if (!/^[A-Za-z0-9_]{3,30}$/.test(username.trim())) return "Username must be 3–30 characters using letters, numbers, or underscores.";
    if (email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Enter a valid email address.";
    if (password.length < 10 || password.length > 72) return "Password must be between 10 and 72 characters.";
    if (password !== confirmation) return "Passwords do not match.";
    if (role === "ROLE_ADMIN" && !/^\d{6}$/.test(mfaCode)) return "Enter your current six-digit MFA code to create an administrator.";
    return null;
  };

  const createUser = async () => {
    const validationError = validateForm();
    if (validationError) {
      setCreateError(validationError);
      return;
    }

    const body: UserCreateRequest = {
      username: username.trim(),
      email: email.trim(),
      password,
      roles: [role],
      ...(role === "ROLE_ADMIN" ? { mfaCode } : {}),
    };

    setCreating(true);
    setCreateError(null);
    setSuccess(null);
    try {
      const created = await adminService.createUser(body);
      setSuccess(`Created ${created.username}.`);
      setUsername("");
      setEmail("");
      setPassword("");
      setConfirmation("");
      setRole("ROLE_USER");
      setMfaCode("");
      await loadUsers(0);
    } catch (reason) {
      setCreateError(apiErrorMessage(reason));
    } finally {
      setCreating(false);
    }
  };

  const changeForm = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setCreateError(null);
    setSuccess(null);
  };

  return (
    <PageScreen title="Users">
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void loadUsers(0, true); }} tintColor={c.pr} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <Card style={{ padding: 16, gap: 12 }}>
          <View>
            <Txt s={17} w={650}>Create user</Txt>
            <Txt s={12.5} c={c.mu} style={{ marginTop: 3 }}>Provision a user or administrator account.</Txt>
          </View>
          {createError ? <ErrorBox msg={createError} /> : null}
          {success ? <View style={{ padding: 12, borderRadius: 10, backgroundColor: c.yess }}><Txt s={13.5} w={550} c={c.yes}>{success}</Txt></View> : null}
          <Field label="Username"><TextInput value={username} onChangeText={changeForm(setUsername)} autoCapitalize="none" autoCorrect={false} placeholder="username" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
          <Field label="Email"><TextInput value={email} onChangeText={changeForm(setEmail)} autoCapitalize="none" keyboardType="email-address" placeholder="user@example.com" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
          <Field label="Password"><TextInput value={password} onChangeText={changeForm(setPassword)} secureTextEntry placeholder="10–72 characters" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
          <Field label="Confirm password"><TextInput value={confirmation} onChangeText={changeForm(setConfirmation)} secureTextEntry placeholder="Repeat password" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
          <Field label="Role"><Chips items={ROLES} value={role} onChange={(next) => { setRole(next); setCreateError(null); setSuccess(null); }} scroll={false} /></Field>
          {role === "ROLE_ADMIN" ? <Field label="Your administrator MFA code"><TextInput value={mfaCode} onChangeText={(value) => changeForm(setMfaCode)(value.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="000000" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field> : null}
          <Button label={creating ? "Creating…" : "Create user"} disabled={creating} onPress={() => { void createUser(); }} bg={c.pr} color="#fff" />
        </Card>

        <Card style={{ padding: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
            <Txt s={17} w={650}>User accounts</Txt>
            <Txt s={12.5} mono c={c.mu}>{page.totalElements}</Txt>
          </View>
          <TextInput value={search} onChangeText={setSearch} autoCapitalize="none" placeholder="Search loaded users" placeholderTextColor={c.mu} style={inputStyle(c)} />
          {listError ? <ApiFailure message={listError} retry={() => { void loadUsers(0); }} /> : null}
          {loading && users.length === 0 ? <LoadingState label="Loading users…" /> : null}
          {!loading && filtered.length === 0 ? <EmptyState title={search ? "No matching users" : "No users"} message={search ? "Search applies to the pages currently loaded." : undefined} /> : null}
          {filtered.map((user) => (
            <Card
              key={user.id}
              onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: String(user.id) } })}
              style={{ padding: 14, gap: 6, shadowOpacity: 0 }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                <Txt s={14.5} w={620} style={{ flex: 1 }} numberOfLines={1}>{user.username}</Txt>
                <Txt s={11.5} w={650} c={user.accountEnabled ? c.yes : c.no}>{user.accountEnabled ? "ACTIVE" : "DEACTIVATED"}</Txt>
              </View>
              <Txt s={12.5} c={c.mu} numberOfLines={1}>{user.email}</Txt>
              <Txt s={11.5} c={c.tx2}>{user.roles.join(", ")} · ID {user.id}</Txt>
            </Card>
          ))}
          {page.hasNext ? <Button label={loading ? "Loading…" : "Load more users"} disabled={loading} onPress={() => { void loadUsers(page.page + 1); }} bg={c.sf} color={c.tx} border={c.bd2} /> : null}
          {search ? <Txt s={11.5} c={c.mu} center>Search covers {users.length} loaded account{users.length === 1 ? "" : "s"}.</Txt> : null}
        </Card>
      </ScrollView>
    </PageScreen>
  );
}
