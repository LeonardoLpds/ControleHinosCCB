import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { parseSong } from '@/lib/domain';
import type { Position, ServiceType } from '@/lib/domain';
import { invokePerformanceSubmission } from '@/lib/performance-submission';
import type { PerformanceSubmission } from '@/lib/performance-submission';
import type { Role } from '@/lib/rbac';
import { normalizeEmail } from '@/lib/email-validation';

export type Membership = { congregation_id: string; role: Role; display_name: string };
export type MembershipWithCongregation = Membership & { congregationName: string | null };
export type Congregation = { id: string; name: string; city: string | null };
export type Service = { id: string; service_date: string; service_type: ServiceType; removed_at: string | null };
export type Performance = { id: string; service_id: string; kind: 'hymn' | 'chorus'; number: number; position: Position; ordinal: number; removed_at: string | null; created_by: string };
export type Member = { user_id: string; display_name: string; role: string; identity_confirmed: boolean };
export type WriteRequest = { id: string; user_id: string; status: string };

type SessionContextValue = {
  configured: boolean;
  ready: boolean;
  session: Session | null;
  membership: MembershipWithCongregation | null;
  role: Role | null;
  congregationName: string;
  services: Service[];
  performances: Performance[];
  members: Member[];
  requests: WriteRequest[];
  message: string;
  busy: boolean;
  setMessage: (message: string) => void;
  load: () => Promise<void>;
  run: (action: () => PromiseLike<unknown>, success: string) => Promise<boolean>;
  startAnonymous: (displayName: string) => Promise<boolean>;
  sendEmailLink: (email: string, displayName: string) => Promise<boolean>;
  linkEmail: (email: string) => Promise<boolean>;
  discover: (query: string, city: string) => Promise<Congregation[]>;
  createCongregation: (name: string, city: string | null, memberName: string, memberEmail: string) => Promise<boolean>;
  joinCongregation: (congregationId: string, memberName: string) => Promise<boolean>;
  redeemInvitation: (code: string, memberName: string) => Promise<boolean>;
  leaveCongregation: () => Promise<boolean>;
  requestWritingAccess: () => Promise<boolean>;
  issueInvitation: (inviteRole: 'read' | 'write') => Promise<string | null>;
  appendSong: (submission: PerformanceSubmission) => Promise<boolean>;
  saveCorrection: (id: string, value: string, position: Position) => Promise<boolean>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [membership, setMembership] = useState<MembershipWithCongregation | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [performances, setPerformances] = useState<Performance[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [requests, setRequests] = useState<WriteRequest[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [loadedUserId, setLoadedUserId] = useState<string | null | undefined>(isSupabaseConfigured ? undefined : null);
  const loadSequence = useRef(0);

  const userId = session?.user.id ?? null;
  const role = membership?.role ?? null;
  const dataReady = loadedUserId === userId;

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: auth } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setAuthReady(true);
    });
    return () => {
      active = false;
      auth.subscription.unsubscribe();
    };
  }, []);

  const load = useCallback(async (targetUserId?: string) => {
    const activeUserId = targetUserId ?? userId;
    if (!supabase || !activeUserId) return;
    const sequence = ++loadSequence.current;
    const { data: member } = await supabase
      .from('memberships')
      .select('congregation_id,role,display_name')
      .eq('user_id', activeUserId)
      .maybeSingle();
    if (sequence !== loadSequence.current) return;
    if (!member) {
      setMembership(null);
      setServices([]);
      setPerformances([]);
      setMembers([]);
      setRequests([]);
      return;
    }

    const freshMember = member as Membership;
    // Use the role from the freshly fetched membership, never a stale closure.
    const isAdmin = freshMember.role === 'admin';
    const [congregationResult, serviceResult, memberResult, requestResult] = await Promise.all([
      supabase.from('congregations').select('id,name,city').eq('id', freshMember.congregation_id).maybeSingle(),
      supabase
        .from('services')
        .select('id,service_date,service_type,removed_at')
        .eq('congregation_id', freshMember.congregation_id)
        .order('service_date', { ascending: false })
        .limit(100),
      isAdmin ? supabase.rpc('list_members') : Promise.resolve({ data: [] as Member[] }),
      isAdmin
        ? supabase.from('write_requests').select('id,user_id,status').eq('congregation_id', freshMember.congregation_id).eq('status', 'pending')
        : Promise.resolve({ data: [] as WriteRequest[] }),
    ]);
    if (sequence !== loadSequence.current) return;

    setMembership({ ...freshMember, congregationName: congregationResult.data?.name ?? null });
    setServices((serviceResult.data ?? []) as Service[]);
    setMembers((memberResult.data ?? []) as Member[]);
    setRequests((requestResult.data ?? []) as WriteRequest[]);

    if (serviceResult.data?.length) {
      const ids = serviceResult.data.map((service) => service.id);
      const { data } = await supabase
        .from('performances')
        .select('id,service_id,kind,number,position,ordinal,removed_at,created_by')
        .in('service_id', ids)
        .order('ordinal');
      if (sequence !== loadSequence.current) return;
      setPerformances((data ?? []) as Performance[]);
    } else setPerformances([]);
  }, [userId]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    const sync = async () => {
      if (!userId) {
        setMembership(null);
        setServices([]);
        setPerformances([]);
        setMembers([]);
        setRequests([]);
        if (active) setLoadedUserId(null);
        return;
      }
      await load();
      if (active) setLoadedUserId(userId);
    };
    void sync();
    return () => { active = false; };
  }, [authReady, userId, load]);

  const congregationId = membership?.congregation_id;
  useEffect(() => {
    if (!congregationId || !userId || !supabase) return;
    const channel = supabase.channel(`congregation:${congregationId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'performances' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'memberships', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'write_requests', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [congregationId, userId, load]);

  const run = useCallback(async (action: () => PromiseLike<unknown>, success: string) => {
    if (!supabase) return false;
    setBusy(true);
    setMessage('');
    try {
      const result = await action() as { error?: { message: string }; data?: unknown };
      if (result?.error) throw result.error;
      setMessage(success);
      await load();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [load]);

  const startAnonymous = useCallback(async (displayName: string) => {
    if (!supabase) return false;
    const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName || 'Participante' } } });
    if (error) {
      setMessage(error.message);
      return false;
    }
    setSession(data.session);
    setMessage('Sessão anônima iniciada.');
    return true;
  }, []);

  const sendEmailLink = useCallback(async (email: string, displayName: string) => {
    if (!supabase) return false;
    if (!email.includes('@')) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    const redirect = Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth/callback');
    return run(
      () => supabase!.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirect, data: { display_name: displayName || 'Participante' } } }),
      'Link de acesso enviado. Confirme o e-mail para criar ou recuperar a conta.',
    );
  }, [run]);

  const linkEmail = useCallback(async (email: string) => {
    if (!supabase || !session) return false;
    if (!email.includes('@')) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    const redirect = Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth/callback');
    return run(
      () => supabase!.auth.updateUser({ email: email.trim() }, { emailRedirectTo: redirect }),
      'Confirme o e-mail enviado para vincular sua conta.',
    );
  }, [run, session]);

  const discover = useCallback(async (query: string, city: string) => {
    if (!supabase) return [];
    let search = supabase.from('congregations').select('id,name,city');
    if (query.trim()) search = search.ilike('name', `%${query.trim()}%`);
    if (city.trim()) search = search.ilike('city', `%${city.trim()}%`);
    const { data, error } = await search.limit(25);
    if (error) {
      setMessage(error.message);
      return [];
    }
    return (data ?? []) as Congregation[];
  }, []);

  const createCongregation = useCallback(async (name: string, city: string | null, memberName: string, memberEmail: string) => {
    if (!supabase) return false;
    setBusy(true);
    setMessage('');
    try {
      let activeSession = session;
      if (!activeSession) {
        const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: memberName || 'Admin' } } });
        if (error) throw error;
        activeSession = data.session;
        setSession(activeSession);
      }
      const { error } = await supabase.rpc('create_congregation', {
        congregation_name: name,
        congregation_city: city,
        member_name: memberName || 'Admin',
        member_email: normalizeEmail(memberEmail),
      });
      if (error) throw error;
      setMessage('Comum Congregação criada.');
      await load(activeSession?.user.id);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [load, session]);

  const joinCongregation = useCallback((congregationIdValue: string, memberName: string) => {
    if (!supabase) return Promise.resolve(false);
    return run(
      () => supabase!.rpc('join_congregation', { target_congregation: congregationIdValue, member_name: memberName || 'Participante' }),
      'Entrada confirmada com acesso de leitura.',
    );
  }, [run]);

  const redeemInvitation = useCallback((code: string, memberName: string) => {
    if (!supabase) return Promise.resolve(false);
    return run(
      () => supabase!.rpc('redeem_invitation', { invite_code: code.trim(), member_name: memberName || 'Participante' }),
      'Convite aceito.',
    );
  }, [run]);

  const leaveCongregation = useCallback(() => {
    if (!supabase) return Promise.resolve(false);
    return run(() => supabase!.rpc('leave_congregation'), 'Você saiu da Comum Congregação.');
  }, [run]);

  const requestWritingAccess = useCallback(() => {
    if (!supabase) return Promise.resolve(false);
    return run(() => supabase!.rpc('request_writing_access'), 'Solicitação enviada ao Admin.');
  }, [run]);

  const issueInvitation = useCallback(async (inviteRole: 'read' | 'write') => {
    if (!supabase) return null;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('issue_invitation', { invite_role: inviteRole });
      if (error) throw error;
      setMessage('Convite gerado. Compartilhe o código.');
      return (data as string | null) ?? null;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar o convite.');
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const appendSong = useCallback(async (submission: PerformanceSubmission) => {
    if (!parseSong(submission.value)) {
      setMessage('Use um Hino de 1 a 480 ou Coro no formato C1 a C6.');
      return false;
    }
    if (!supabase) return false;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await invokePerformanceSubmission(submission, (args) => supabase!.rpc('append_performance', args));
      if (error) throw error;
    } catch (error) {
      setBusy(false);
      setMessage(`Falha ao salvar. O rascunho foi mantido: ${error instanceof Error ? error.message : 'erro de conexão'}`);
      return false;
    }
    setBusy(false);
    setMessage('Execução registrada.');
    await load();
    return true;
  }, [load]);

  const saveCorrection = useCallback((id: string, value: string, position: Position) => {
    const parsed = parseSong(value);
    if (!parsed) {
      setMessage('Use um Hino de 1 a 480 ou Coro no formato C1 a C6.');
      return Promise.resolve(false);
    }
    if (!supabase) return Promise.resolve(false);
    return run(
      () => supabase!.rpc('update_performance', { target_id: id, song_kind: parsed.kind, song_number: parsed.number, liturgical_position: position }),
      'Execução corrigida.',
    );
  }, [run]);

  const value = useMemo<SessionContextValue>(() => ({
    configured: isSupabaseConfigured,
    ready: authReady && dataReady,
    session,
    membership,
    role,
    congregationName: membership?.congregationName ?? 'Comum Congregação',
    services,
    performances,
    members,
    requests,
    message,
    busy,
    setMessage,
    load,
    run,
    startAnonymous,
    sendEmailLink,
    linkEmail,
    discover,
    createCongregation,
    joinCongregation,
    redeemInvitation,
    leaveCongregation,
    requestWritingAccess,
    issueInvitation,
    appendSong,
    saveCorrection,
  }), [
    authReady, dataReady, session, membership, role, services, performances, members, requests,
    message, busy, load, run, startAnonymous, sendEmailLink, linkEmail, discover, createCongregation,
    joinCongregation, redeemInvitation, leaveCongregation, requestWritingAccess, issueInvitation,
    appendSong, saveCorrection,
  ]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
