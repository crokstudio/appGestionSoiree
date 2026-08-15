"use client";

import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Bell,
  CalendarDays,
  Camera,
  CarFront,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Copy,
  CreditCard,
  Euro,
  GlassWater,
  Home,
  ImagePlus,
  ListChecks,
  LockKeyhole,
  LogOut,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PackagePlus,
  Pencil,
  Plus,
  QrCode,
  ReceiptText,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { authClient } from "../lib/auth-client";

type View = "home" | "events" | "event" | "balances" | "profile";
type EventTab = "organise" | "chat" | "expenses" | "photos";
type Sheet = "create" | "expense" | "share" | "payment" | "module" | null;

type Participant = {
  id: string;
  name: string;
  initials: string;
  color: string;
};

type Party = {
  id: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  dateShort: string;
  time: string;
  place: string;
  address: string;
  participants: number;
  approval: boolean;
  expiry: "Immédiate" | "24 h" | "48 h";
};

type ApiParty = {
  id: string;
  title: string;
  startsAt: number;
  endsAt: number;
  placeLabel: string | null;
  address?: string | null;
  joinPolicy: "open" | "approval";
  deleteDelayHours: 0 | 24 | 48;
  participantCount: number;
  role: "organizer" | "participant";
};

type Task = {
  id: string;
  label: string;
  owner: string | null;
  done: boolean;
};

type Message = {
  id: string;
  author: string;
  initials: string;
  color: string;
  text: string;
  time: string;
  mine?: boolean;
};

type Expense = {
  id: string;
  label: string;
  payer: string;
  amount: number;
  splitCount: number;
  icon: "drink" | "car" | "home";
};

type FinanceParticipant = {
  id: string;
  userId: string;
  name: string;
};

type ProfileSummary = {
  displayName: string;
  email: string;
  ibanLast4?: string | null;
  avatarUrl?: string | null;
};

type Debt = {
  id: string;
  direction: "outgoing" | "incoming";
  amountMinor: number;
  currency: string;
  eventTitle: string;
  personName: string;
  iban: string | null;
  bankHolder: string | null;
  lastReminderAt: number | null;
  paymentPending?: boolean;
};

type EventMember = {
  id: string;
  name: string;
  status: "active" | "pending";
  role: "organizer" | "participant";
};

type PartyModule = { id: string; title: string; description: string; icon: string; mode: string; templateSlug: string | null };
type PartyModuleItem = { id: string; moduleId: string; title: string; description: string; capacity: number | null; selectedQuantity: number; selectedBy: string | null; selectedByMe: number };

const participants: Participant[] = [
  { id: "elann", name: "Elann", initials: "EF", color: "peach" },
  { id: "camille", name: "Camille", initials: "CM", color: "mint" },
  { id: "marie", name: "Marie", initials: "MR", color: "pink" },
  { id: "lucas", name: "Lucas", initials: "LC", color: "blue" },
  { id: "jules", name: "Jules", initials: "JL", color: "yellow" },
];

const initialParties: Party[] = [
  {
    id: "apero-terrasse",
    title: "Apéro terrasse & dernier métro",
    subtitle: "Soirée chez Camille",
    dateLabel: "Ce soir",
    dateShort: "15 AOÛT",
    time: "19:30",
    place: "Saint-Gilles",
    address: "Rue de la Victoire 118, Bruxelles",
    participants: 12,
    approval: true,
    expiry: "24 h",
  },
  {
    id: "barbecue",
    title: "Barbecue de fin d’été",
    subtitle: "Chez Jules",
    dateLabel: "Samedi prochain",
    dateShort: "22 AOÛT",
    time: "16:00",
    place: "Uccle",
    address: "Avenue des Héros 24, Uccle",
    participants: 16,
    approval: false,
    expiry: "48 h",
  },
];

const initialTasks: Task[] = [
  { id: "ice", label: "Prendre 3 sacs de glaçons", owner: null, done: false },
  { id: "speaker", label: "Ramener une enceinte", owner: "Marie", done: false },
  { id: "keys", label: "Récupérer les clés chez Anna", owner: "Elann", done: true },
];

const initialMessages: Message[] = [
  { id: "m1", author: "Camille", initials: "CM", color: "mint", text: "La terrasse est prête ☀️ Entrez directement par la petite porte à gauche.", time: "18:06" },
  { id: "m2", author: "Lucas", initials: "LC", color: "blue", text: "Je pars de Flagey vers 19h, j’ai encore 2 places !", time: "18:12" },
  { id: "m3", author: "Elann", initials: "EF", color: "peach", text: "Parfait, je prends les glaçons en route.", time: "18:14", mine: true },
];

const initialExpenses: Expense[] = [
  { id: "e1", label: "Courses apéro", payer: "Camille", amount: 86.4, splitCount: 12, icon: "drink" },
  { id: "e2", label: "Taxi du retour", payer: "Elann", amount: 32, splitCount: 4, icon: "car" },
  { id: "e3", label: "Location terrasse", payer: "Jules", amount: 120, splitCount: 12, icon: "home" },
];

const money = new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" });

function Avatar({ person, size = "medium" }: { person: Participant; size?: "small" | "medium" | "large" }) {
  return <span className={`person-avatar ${person.color} avatar-${size}`} title={person.name}>{person.initials}</span>;
}

function SheetPanel({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop">
      <button className="sheet-dismiss" onClick={onClose} aria-label="Fermer la fenêtre" />
      <section className="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-handle" />
        <header className="sheet-header">
          <div>{eyebrow && <p className="mini-eyebrow">{eyebrow}</p>}<h2 id="sheet-title">{title}</h2></div>
          <button className="round-button quiet" onClick={onClose} aria-label="Fermer"><X size={20} /></button>
        </header>
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  );
}

function Logo() {
  return <span className="logo-lockup"><span className="brand-mark">b</span><strong>Bande</strong></span>;
}

function partyFromApi(record: ApiParty): Party {
  const startsAt = new Date(Number(record.startsAt));
  const dateShort = startsAt.toLocaleDateString("fr-BE", { day: "2-digit", month: "short" }).replace(".", "").toUpperCase();
  return {
    id: record.id,
    title: record.title,
    subtitle: record.role === "organizer" ? "Organisée par toi" : "Tu participes",
    dateLabel: startsAt.toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" }),
    dateShort,
    time: startsAt.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }),
    place: record.placeLabel || "Lieu à préciser",
    address: record.address || "Adresse à préciser",
    participants: Number(record.participantCount) || 1,
    approval: record.joinPolicy === "approval",
    expiry: record.deleteDelayHours === 0 ? "Immédiate" : `${record.deleteDelayHours} h`,
  };
}

export default function BandeApp({ demoMode = false, inviteToken = "" }: { demoMode?: boolean; inviteToken?: string }) {
  const sessionQuery = authClient.useSession();
  const [view, setView] = useState<View>("home");
  const [tab, setTab] = useState<EventTab>("organise");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [parties, setParties] = useState<Party[]>(demoMode ? initialParties : []);
  const [activePartyId, setActivePartyId] = useState(initialParties[0].id);
  const [tasks, setTasks] = useState<Task[]>(demoMode ? initialTasks : []);
  const [messages, setMessages] = useState<Message[]>(demoMode ? initialMessages : []);
  const [expenses, setExpenses] = useState<Expense[]>(demoMode ? initialExpenses : []);
  const [photos, setPhotos] = useState<string[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [remoteLoaded, setRemoteLoaded] = useState(demoMode);
  const [loadError, setLoadError] = useState("");
  const [inviteUrls, setInviteUrls] = useState<Record<string, string>>({});
  const [financeParticipants, setFinanceParticipants] = useState<FinanceParticipant[]>([]);
  const [currentFinanceParticipantId, setCurrentFinanceParticipantId] = useState("");
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [selectedDebt, setSelectedDebt] = useState<Debt | null>(null);
  const [eventMembers, setEventMembers] = useState<EventMember[]>([]);
  const [canManageMembers, setCanManageMembers] = useState(false);
  const [partyModules, setPartyModules] = useState<PartyModule[]>([]);
  const [moduleItems, setModuleItems] = useState<PartyModuleItem[]>([]);
  const [inviteState, setInviteState] = useState<"idle" | "pending" | "joined" | "error">("idle");
  const [expandedModule, setExpandedModule] = useState("car");
  const [carChoice, setCarChoice] = useState<string | null>(null);
  const [bringChoice, setBringChoice] = useState<string[]>(["Glaçons"]);
  const [sleepChoice, setSleepChoice] = useState<string | null>(null);
  const inviteAttempted = useRef(false);

  const userId = sessionQuery.data?.user.id;
  const userName = sessionQuery.data?.user.name?.trim() || "toi";
  const activeParty = parties.find((party) => party.id === activePartyId) ?? parties[0] ?? initialParties[0];
  const totalExpenses = useMemo(() => expenses.reduce((total, expense) => total + expense.amount, 0), [expenses]);

  useEffect(() => {
    if (demoMode || !userId) return;
    const controller = new AbortController();
    fetch("/api/events", { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json() as { events?: ApiParty[]; error?: string };
        if (!response.ok) throw new Error(payload.error || "Impossible de charger tes soirées.");
        return (payload.events ?? []).map(partyFromApi);
      })
      .then((loadedParties) => {
        setParties(loadedParties);
        if (loadedParties[0]) setActivePartyId(loadedParties[0].id);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Impossible de charger tes soirées.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setRemoteLoaded(true);
      });
    return () => controller.abort();
  }, [demoMode, userId]);

  useEffect(() => {
    if (demoMode || !userId) return;
    const controller = new AbortController();
    fetch("/api/profile", { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json() as { profile?: { displayName?: string; name?: string; email?: string; ibanLast4?: string | null; avatarUrl?: string | null }; error?: string };
        if (!response.ok) throw new Error(payload.error || "Impossible de charger ton profil.");
        if (payload.profile) {
          setProfile({
            displayName: payload.profile.displayName || payload.profile.name || userName,
            email: payload.profile.email || sessionQuery.data?.user.email || "",
            ibanLast4: payload.profile.ibanLast4,
            avatarUrl: payload.profile.avatarUrl,
          });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [demoMode, sessionQuery.data?.user.email, userId, userName]);

  useEffect(() => {
    if (demoMode || !userId || view !== "balances") return;
    const controller = new AbortController();
    fetch("/api/debts", { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json() as { debts?: Debt[]; error?: string };
        if (!response.ok) throw new Error(payload.error || "Impossible de charger les soldes.");
        setDebts(payload.debts ?? []);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setToast(error instanceof Error ? error.message : "Impossible de charger les soldes.");
      });
    return () => controller.abort();
  }, [demoMode, userId, view]);

  useEffect(() => {
    if (demoMode || !userId || !inviteToken || inviteState !== "idle" || inviteAttempted.current) return;
    inviteAttempted.current = true;
    fetch(`/api/invites/${encodeURIComponent(inviteToken)}`, { method: "POST" })
      .then(async (response) => {
        const payload = await response.json() as { status?: "active" | "pending"; eventId?: string; error?: string };
        if (!response.ok) throw new Error(payload.error || "Impossible de rejoindre cette soirée.");
        setInviteState(payload.status === "pending" ? "pending" : "joined");
        if (payload.eventId && payload.status === "active") {
          setActivePartyId(payload.eventId);
          setView("event");
        }
        const eventsResponse = await fetch("/api/events");
        if (eventsResponse.ok) {
          const eventsPayload = await eventsResponse.json() as { events?: ApiParty[] };
          setParties((eventsPayload.events ?? []).map(partyFromApi));
        }
      })
      .catch((error: unknown) => {
        setInviteState("error");
        setLoadError(error instanceof Error ? error.message : "Impossible de rejoindre cette soirée.");
      });
  }, [demoMode, inviteState, inviteToken, userId]);

  useEffect(() => {
    if (demoMode || !userId || view !== "event" || !parties.some((party) => party.id === activePartyId)) return;
    const controller = new AbortController();
    const loadEventData = async () => {
      const endpoints = ["tasks", "chat", "expenses", "photos", "members", "modules"] as const;
      const responses = await Promise.all(endpoints.map((endpoint) => fetch(`/api/events/${activePartyId}/${endpoint}`, { signal: controller.signal })));
      const [taskPayload, chatPayload, expensePayload, photoPayload, memberPayload, modulePayload] = await Promise.all(responses.map(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error((payload as { error?: string }).error || "Une partie de la soirée n’a pas pu être chargée.");
        return payload;
      }));
      if (controller.signal.aborted) return;
      setTasks(((taskPayload as { tasks?: Array<{ id: string; title: string; status: string; assignees: string | null }> }).tasks ?? []).map((task) => ({
        id: task.id,
        label: task.title,
        owner: task.assignees || null,
        done: task.status === "completed",
      })));
      setMessages(((chatPayload as { messages?: Array<{ id: string; authorId: string; authorName: string; body: string; createdAt: number }> }).messages ?? []).map((message) => ({
        id: message.id,
        author: message.authorName,
        initials: message.authorName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
        color: "mint",
        text: message.body,
        time: new Date(Number(message.createdAt)).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }),
        mine: message.authorId === userId,
      })));
      const expenseData = expensePayload as {
        expenses?: Array<{ id: string; description: string; amountMinor: number; createdBy: string }>;
        participants?: FinanceParticipant[];
        currentParticipantId?: string;
      };
      setExpenses((expenseData.expenses ?? []).map((expense) => ({
        id: expense.id,
        label: expense.description,
        payer: expense.createdBy,
        amount: Number(expense.amountMinor) / 100,
        splitCount: expenseData.participants?.length || 1,
        icon: "drink",
      })));
      setFinanceParticipants(expenseData.participants ?? []);
      setCurrentFinanceParticipantId(expenseData.currentParticipantId || "");
      setPhotos(((photoPayload as { photos?: Array<{ url: string }> }).photos ?? []).map((photo) => photo.url));
      const memberData = memberPayload as { members?: EventMember[]; canManage?: boolean };
      setEventMembers(memberData.members ?? []);
      setCanManageMembers(Boolean(memberData.canManage));
      const moduleData = modulePayload as { modules?: PartyModule[]; items?: PartyModuleItem[] };
      setPartyModules(moduleData.modules ?? []);
      setModuleItems((moduleData.items ?? []).map((item) => ({ ...item, capacity: item.capacity == null ? null : Number(item.capacity), selectedQuantity: Number(item.selectedQuantity), selectedByMe: Number(item.selectedByMe) })));
    };
    loadEventData().catch((error: unknown) => {
      if (!controller.signal.aborted) setToast(error instanceof Error ? error.message : "Impossible de charger cette soirée.");
    });
    return () => controller.abort();
  }, [activePartyId, demoMode, parties, userId, view]);

  useEffect(() => {
    if (demoMode || !userId || view !== "event" || tab !== "chat" || !parties.some((party) => party.id === activePartyId)) return;
    let stopped = false;
    const refreshChat = async () => {
      const response = await fetch(`/api/events/${activePartyId}/chat`);
      if (!response.ok || stopped) return;
      const payload = await response.json() as { messages?: Array<{ id: string; authorId: string; authorName: string; body: string; createdAt: number }> };
      if (stopped) return;
      setMessages((payload.messages ?? []).map((message) => ({ id: message.id, author: message.authorName, initials: message.authorName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(), color: "mint", text: message.body, time: new Date(Number(message.createdAt)).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }), mine: message.authorId === userId })));
    };
    const interval = window.setInterval(refreshChat, 3000);
    return () => { stopped = true; window.clearInterval(interval); };
  }, [activePartyId, demoMode, parties, tab, userId, view]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast((current) => current === message ? null : current), 2800);
  }

  function openParty(id: string, nextTab: EventTab = "organise") {
    setActivePartyId(id);
    setTab(nextTab);
    setView("event");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function navigate(next: View) {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function shareParty() {
    let url = inviteUrls[activeParty.id];
    if (!url && demoMode) url = `${window.location.origin}/?demo=1&join=DEMO-BANDE`;
    if (!url) {
      try {
        const response = await fetch(`/api/events/${activeParty.id}/invite`, { method: "POST" });
        const payload = await response.json() as { inviteUrl?: string; error?: string };
        if (!response.ok || !payload.inviteUrl) throw new Error(payload.error || "Impossible de créer le lien d’invitation.");
        url = payload.inviteUrl;
        setInviteUrls((current) => ({ ...current, [activeParty.id]: payload.inviteUrl as string }));
      } catch (error) {
        notify(error instanceof Error ? error.message : "Impossible de créer le lien d’invitation.");
        return;
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: activeParty.title, text: `Rejoins ${activeParty.title} sur Bande`, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await navigator.clipboard?.writeText(url);
    notify("Lien d’invitation copié");
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = messageDraft.trim();
    if (!text) return;
    const clientMessageId = crypto.randomUUID();
    const optimisticMessage: Message = {
      id: clientMessageId,
      author: userName,
      initials: userName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
      color: "peach",
      text,
      time: new Date().toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }),
      mine: true,
    };
    setMessages((current) => [...current, optimisticMessage]);
    setMessageDraft("");
    if (demoMode) return;
    try {
      const response = await fetch(`/api/events/${activeParty.id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, clientMessageId }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Le message n’a pas pu être envoyé.");
    } catch (error) {
      setMessages((current) => current.filter((message) => message.id !== clientMessageId));
      notify(error instanceof Error ? error.message : "Le message n’a pas pu être envoyé.");
    }
  }

  async function submitParty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    if (!title) return;
    const date = String(data.get("date") || "");
    const time = String(data.get("time") || "20:00");
    const durationHours = Math.min(48, Math.max(1, Number(data.get("durationHours") || 6)));
    const startsAt = new Date(`${date}T${time}`);
    if (!Number.isFinite(startsAt.getTime())) {
      notify("Choisis une date et une heure valides.");
      return;
    }
    const expiry = String(data.get("expiry") || "24 h") as Party["expiry"];
    let eventId = crypto.randomUUID();
    let inviteUrl = "";
    if (!demoMode) {
      try {
        const response = await fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            startsAt: startsAt.toISOString(),
            endsAt: new Date(startsAt.getTime() + durationHours * 3_600_000).toISOString(),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Brussels",
            placeLabel: String(data.get("place") || ""),
            address: String(data.get("address") || ""),
            joinPolicy: data.get("approval") === "on" ? "approval" : "open",
            deleteDelayHours: expiry === "Immédiate" ? 0 : Number.parseInt(expiry, 10),
            templates: data.getAll("templates").map(String),
          }),
        });
        const payload = await response.json() as { event?: { id: string }; inviteUrl?: string; error?: string };
        if (!response.ok || !payload.event) throw new Error(payload.error || "La soirée n’a pas pu être créée.");
        eventId = payload.event.id;
        inviteUrl = payload.inviteUrl || "";
      } catch (error) {
        notify(error instanceof Error ? error.message : "La soirée n’a pas pu être créée.");
        return;
      }
    }
    const party: Party = {
      id: eventId,
      title,
      subtitle: `Organisée par ${userName === "toi" ? "toi" : userName}`,
      dateLabel: startsAt.toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" }),
      dateShort: startsAt.toLocaleDateString("fr-BE", { day: "2-digit", month: "short" }).replace(".", "").toUpperCase(),
      time,
      place: String(data.get("place") || "Lieu à préciser"),
      address: String(data.get("address") || "Adresse à préciser"),
      participants: 1,
      approval: data.get("approval") === "on",
      expiry,
    };
    if (inviteUrl) setInviteUrls((current) => ({ ...current, [party.id]: inviteUrl }));
    setParties((current) => [party, ...current]);
    setSheet(null);
    setActivePartyId(party.id);
    setView("event");
    setTab("organise");
    notify("Soirée créée — le lien est prêt");
  }

  async function submitExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = Number(data.get("amount"));
    const label = String(data.get("label") ?? "").trim();
    if (!label || !Number.isFinite(amount) || amount <= 0) return;
    const payerId = String(data.get("payer") || currentFinanceParticipantId);
    const splitMethod = String(data.get("split") || "equal") as "equal" | "exact" | "shares" | "percentage";
    const available = financeParticipants.length ? financeParticipants : participants.map((person) => ({ id: person.id, userId: person.id, name: person.name }));
    const selected = available.filter((person) => data.get(`include-${person.id}`) === "on");
    if (!selected.length) {
      notify("Choisis au moins une personne pour la répartition.");
      return;
    }
    const splitInputs = selected.map((person) => {
      const raw = Number(data.get(`value-${person.id}`) || 0);
      const value = splitMethod === "equal" ? 1 : splitMethod === "exact" ? Math.round(raw * 100) : splitMethod === "percentage" ? Math.round(raw * 100) : Math.round(raw);
      return { participantId: person.id, value };
    });
    let expenseId = crypto.randomUUID();
    if (!demoMode) {
      try {
        const response = await fetch(`/api/events/${activeParty.id}/expenses`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description: label, amountMinor: Math.round(amount * 100), payerId, splitMethod, participants: splitInputs }),
        });
        const payload = await response.json() as { expense?: { id: string }; error?: string };
        if (!response.ok || !payload.expense) throw new Error(payload.error || "La dépense n’a pas pu être ajoutée.");
        expenseId = payload.expense.id;
      } catch (error) {
        notify(error instanceof Error ? error.message : "La dépense n’a pas pu être ajoutée.");
        return;
      }
    }
    const payer = available.find((person) => person.id === payerId)?.name || userName;
    setExpenses((current) => [{ id: expenseId, label, payer, amount, splitCount: selected.length, icon: "drink" }, ...current]);
    setSheet(null);
    notify("Dépense ajoutée et répartie");
  }

  async function toggleTask(taskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    const mine = Boolean(task?.owner?.split(", ").includes(userName));
    if (!demoMode) {
      try {
        const response = await fetch(`/api/events/${activeParty.id}/tasks/${taskId}/claim`, { method: mine ? "DELETE" : "POST" });
        const payload = await response.json() as { error?: string };
        if (!response.ok) throw new Error(payload.error || "La tâche n’a pas pu être mise à jour.");
      } catch (error) {
        notify(error instanceof Error ? error.message : "La tâche n’a pas pu être mise à jour.");
        return;
      }
    }
    setTasks((current) => current.map((item) => item.id === taskId ? { ...item, owner: mine ? null : userName } : item));
  }

  async function toggleTaskDone(taskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    if (!demoMode) {
      const response = await fetch(`/api/events/${activeParty.id}/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !task.done }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) {
        notify(payload.error || "La tâche n’a pas pu être mise à jour.");
        return;
      }
    }
    setTasks((current) => current.map((item) => item.id === taskId ? { ...item, done: !item.done } : item));
  }

  async function addTask() {
    const label = window.prompt("Quelle tâche faut-il ajouter ?")?.trim();
    if (!label) return;
    let taskId = crypto.randomUUID();
    if (!demoMode) {
      const response = await fetch(`/api/events/${activeParty.id}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: label, assigneeLimit: 1 }),
      });
      const payload = await response.json() as { task?: { id: string }; error?: string };
      if (!response.ok || !payload.task) {
        notify(payload.error || "La tâche n’a pas pu être ajoutée.");
        return;
      }
      taskId = payload.task.id;
    }
    setTasks((current) => [...current, { id: taskId, label, owner: null, done: false }]);
    notify("Tâche ajoutée");
  }

  async function uploadPhotos(files: FileList | null) {
    if (!files?.length) return;
    const accepted = Array.from(files).filter((file) => file.type.startsWith("image/")).slice(0, 8);
    if (!accepted.length) return;
    if (demoMode) {
      setPhotos((current) => [...accepted.map((file) => URL.createObjectURL(file)), ...current]);
    } else {
      const uploaded: string[] = [];
      for (const file of accepted) {
        const form = new FormData();
        form.set("file", file);
        const response = await fetch(`/api/events/${activeParty.id}/photos`, { method: "POST", body: form });
        const payload = await response.json() as { photo?: { url: string }; error?: string };
        if (!response.ok || !payload.photo) {
          notify(payload.error || `${file.name} n’a pas pu être envoyée.`);
          continue;
        }
        uploaded.push(payload.photo.url);
      }
      setPhotos((current) => [...uploaded, ...current]);
    }
    notify(`${accepted.length} photo${accepted.length > 1 ? "s" : ""} ajoutée${accepted.length > 1 ? "s" : ""}`);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const displayName = String(data.get("displayName") || "").trim();
    if (!displayName) return;
    if (!demoMode) {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          address: String(data.get("address") || ""),
          iban: String(data.get("iban") || ""),
          bankHolder: displayName,
        }),
      });
      const payload = await response.json() as { profile?: { ibanLast4?: string }; error?: string };
      if (!response.ok) {
        notify(payload.error || "Le profil n’a pas pu être enregistré.");
        return;
      }
      setProfile((current) => ({
        displayName,
        email: current?.email || sessionQuery.data?.user.email || "",
        ibanLast4: payload.profile?.ibanLast4 || current?.ibanLast4,
        avatarUrl: current?.avatarUrl,
      }));
    }
    notify("Profil enregistré");
  }

  async function signOut() {
    await authClient.signOut();
    window.location.assign("/connexion");
  }

  async function uploadAvatar(file: File | undefined) {
    if (!file) return;
    if (demoMode) return notify("Photo de profil mise à jour dans la démo");
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/profile/avatar", { method: "POST", body: form });
    const payload = await response.json() as { avatarUrl?: string; error?: string };
    if (!response.ok || !payload.avatarUrl) return notify(payload.error || "La photo n’a pas pu être enregistrée.");
    setProfile((current) => ({ displayName: current?.displayName || userName, email: current?.email || sessionQuery.data?.user.email || "", ibanLast4: current?.ibanLast4, avatarUrl: payload.avatarUrl }));
    notify("Photo de profil enregistrée");
  }

  async function reviewMember(memberId: string, action: "approve" | "decline") {
    const response = await fetch(`/api/events/${activeParty.id}/members/${memberId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
    });
    const payload = await response.json() as { error?: string };
    if (!response.ok) return notify(payload.error || "La demande n’a pas pu être traitée.");
    setEventMembers((current) => current.map((member) => member.id === memberId ? { ...member, status: action === "approve" ? "active" : member.status } : member).filter((member) => action !== "decline" || member.id !== memberId));
    if (action === "approve") setParties((current) => current.map((party) => party.id === activeParty.id ? { ...party, participants: party.participants + 1 } : party));
    notify(action === "approve" ? "Participant accepté" : "Demande refusée");
  }

  async function remindDebt(debt: Debt) {
    const response = await fetch(`/api/debts/${debt.id}/remind`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: true }) });
    const payload = await response.json() as { error?: string };
    notify(response.ok ? `Rappel envoyé à ${debt.personName}` : payload.error || "Le rappel n’a pas pu être envoyé.");
  }

  async function confirmDebt(debt: Debt) {
    const response = await fetch(`/api/debts/${debt.id}/payment`, { method: "PATCH" });
    const payload = await response.json() as { error?: string };
    if (!response.ok) return notify(payload.error || "Le remboursement n’a pas pu être confirmé.");
    setDebts((current) => current.filter((item) => item.id !== debt.id));
    notify("Remboursement confirmé");
  }

  async function markDebtPaid(debt: Debt) {
    const response = await fetch(`/api/debts/${debt.id}/payment`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientRequestId: crypto.randomUUID(), reference: `BANDE-${debt.id.slice(0, 8)}` }) });
    const payload = await response.json() as { error?: string };
    if (!response.ok) return notify(payload.error || "Le virement n’a pas pu être marqué comme envoyé.");
    setDebts((current) => current.map((item) => item.id === debt.id ? { ...item, paymentPending: true } : item));
    setSheet(null);
    notify("Virement envoyé — confirmation en attente");
  }

  async function addPartyModule(label: string) {
    if (demoMode) {
      setSheet(null);
      return notify(`${label} ajouté à la soirée`);
    }
    const definitions: Record<string, { mode: string; icon: string; templateSlug: string }> = {
      Voitures: { mode: "allocation", icon: "car", templateSlug: "cars" },
      "À amener": { mode: "contribution", icon: "glass", templateSlug: "bring" },
      "Où dormir": { mode: "allocation", icon: "bed", templateSlug: "sleep" },
      "Espace libre": { mode: "poll_multiple", icon: "list", templateSlug: "poll" },
    };
    const definition = definitions[label] || definitions["Espace libre"];
    const customTitle = label === "Espace libre" ? window.prompt("Nom de ce nouvel espace ?", "Sondage libre")?.trim() : label;
    if (!customTitle) return;
    const response = await fetch(`/api/events/${activeParty.id}/modules`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: customTitle, ...definition }) });
    const payload = await response.json() as { module?: PartyModule; error?: string };
    if (!response.ok || !payload.module) return notify(payload.error || "L’espace n’a pas pu être ajouté.");
    setPartyModules((current) => [...current, payload.module as PartyModule]);
    setExpandedModule(payload.module.id);
    setSheet(null);
    notify(`${customTitle} ajouté à la soirée`);
  }

  async function addModuleItem(module: PartyModule) {
    const title = window.prompt(module.templateSlug === "cars" ? "Conducteur ou voiture ?" : "Nouvelle option ?")?.trim();
    if (!title) return;
    const capacityText = window.prompt("Nombre de places/quantité (laisser vide si illimité)", "1")?.trim();
    const capacity = capacityText ? Number(capacityText) : null;
    const response = await fetch(`/api/events/${activeParty.id}/modules/${module.id}/items`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, capacity }) });
    const payload = await response.json() as { item?: PartyModuleItem; error?: string };
    if (!response.ok || !payload.item) return notify(payload.error || "L’option n’a pas pu être ajoutée.");
    setModuleItems((current) => [...current, payload.item as PartyModuleItem]);
    notify("Option ajoutée");
  }

  async function toggleModuleItem(module: PartyModule, item: PartyModuleItem) {
    const selected = Boolean(item.selectedByMe);
    const response = await fetch(`/api/events/${activeParty.id}/modules/${module.id}/items/${item.id}/select`, { method: selected ? "DELETE" : "POST" });
    const payload = await response.json() as { error?: string };
    if (!response.ok) return notify(payload.error || "Ce choix n’a pas pu être enregistré.");
    setModuleItems((current) => current.map((currentItem) => currentItem.id === item.id ? { ...currentItem, selectedByMe: selected ? 0 : 1, selectedQuantity: Math.max(0, currentItem.selectedQuantity + (selected ? -1 : 1)), selectedBy: selected ? null : userName } : currentItem));
  }

  function renderHome() {
    const featured = parties[0];
    if (!featured) {
      return (
        <>
          <section className="welcome-block">
            <div><p className="mini-eyebrow purple"><Sparkles size={14} /> BIENVENUE DANS BANDE</p><h1>Salut {userName.split(" ")[0]},<br /><span>on organise quoi ?</span></h1></div>
            <button className="button button-dark desktop-create" onClick={() => setSheet("create")}><Plus size={19} /> Créer une soirée</button>
          </section>
          <section className="empty-home">
            <span className="soft-icon purple-bg"><CalendarDays size={25} /></span>
            <h2>Ta prochaine soirée commence ici</h2>
            <p>Crée un espace, choisis tes modules et partage le lien à ta bande.</p>
            <button className="button button-purple" onClick={() => setSheet("create")}><Plus size={18} /> Créer ma première soirée</button>
          </section>
        </>
      );
    }
    return (
      <>
        <section className="welcome-block">
          <div>
            <p className="mini-eyebrow purple"><Sparkles size={14} /> {featured.dateLabel.toUpperCase()}</p>
            <h1>Salut {userName.split(" ")[0]},<br /><span>on se retrouve où ?</span></h1>
          </div>
          <button className="button button-dark desktop-create" onClick={() => setSheet("create")}><Plus size={19} /> Créer une soirée</button>
        </section>

        <button className="featured-party" onClick={() => openParty(featured.id)} aria-label={`Ouvrir ${featured.title}`}>
          <div className="featured-top"><span className="live-pill"><i /> {featured.dateLabel.toUpperCase()}</span><span className="round-button white"><ArrowRight size={20} /></span></div>
          <div className="featured-copy"><small>{featured.subtitle}</small><h2>{featured.title}</h2></div>
          <div className="featured-meta">
            <span><Clock3 size={16} /><strong>{featured.time}</strong> · {featured.place}</span>
            <span><Users size={16} /><strong>{featured.participants}</strong> participant{featured.participants > 1 ? "s" : ""}</span>
          </div>
          <div className="featured-bottom">
            <div className="avatar-stack">{participants.slice(1, Math.min(featured.participants, 4)).map((person) => <Avatar key={person.id} person={person} size="small" />)}<span className="person-avatar dark avatar-small">{featured.participants}</span></div>
            <span className="message-alert"><i /> Organisation en cours</span>
          </div>
        </button>

        <section className="content-section">
          <header className="section-heading">
            <div><p className="mini-eyebrow muted">À FAIRE AVANT DE PARTIR</p><h2>Ton petit récap</h2></div>
            <button className="link-button" onClick={() => openParty(activeParty.id)}>Tout voir <ChevronRight size={16} /></button>
          </header>
          <div className="quick-grid">
            <button className="quick-card coral" onClick={() => openParty(activeParty.id)}><span className="soft-icon"><ListChecks size={21} /></span><span><strong>{demoMode ? "2 tâches" : "Checklist"}</strong><small>{demoMode ? "encore ouvertes" : "à compléter ensemble"}</small></span><ChevronRight size={18} /></button>
            <button className="quick-card lavender" onClick={() => navigate("balances")}><span className="soft-icon"><ReceiptText size={21} /></span><span><strong>{demoMode ? "18,50 €" : "Tes soldes"}</strong><small>{demoMode ? "à rembourser" : "après chaque soirée"}</small></span><ChevronRight size={18} /></button>
          </div>
        </section>

        <section className="content-section">
          <header className="section-heading compact"><h2>Les prochaines</h2><button className="link-button" onClick={() => navigate("events")}>Toutes <ChevronRight size={16} /></button></header>
          <div className="party-list">
            {parties.slice(1).map((party) => <PartyRow key={party.id} party={party} onOpen={() => openParty(party.id)} />)}
          </div>
        </section>
      </>
    );
  }

  function renderEvents() {
    return (
      <section className="page-stack">
        <header className="page-title-row"><div><p className="mini-eyebrow purple">TON AGENDA</p><h1>Tes soirées</h1></div><button className="button button-dark" onClick={() => setSheet("create")}><Plus size={18} /> <span className="button-label">Créer</span></button></header>
        {demoMode && <div className="info-banner"><span className="soft-icon purple-bg"><ShieldCheck size={20} /></span><div><strong>1 demande à valider</strong><small>Zoé veut rejoindre l’apéro de ce soir.</small></div><button className="small-button" onClick={() => notify("Zoé a rejoint la soirée")}>Voir</button></div>}
        <div className="party-list large-list">{parties.map((party) => <PartyRow key={party.id} party={party} onOpen={() => openParty(party.id)} />)}</div>
        {parties.length === 0
          ? <div className="empty-card"><CalendarDays size={25} /><div><strong>Aucune soirée pour le moment</strong><small>Crée la première puis partage son lien à tes proches.</small></div></div>
          : <div className="empty-card"><CalendarDays size={25} /><div><strong>Les soirées terminées disparaissent</strong><small>Seuls les remboursements encore ouverts restent dans ton historique.</small></div></div>}
      </section>
    );
  }

  function renderBalances() {
    const visibleDebts: Debt[] = demoMode ? [
      { id: "demo-out-1", direction: "outgoing", amountMinor: 1850, currency: "EUR", eventTitle: "Apéro terrasse", personName: "Camille", iban: "BE68539007547034", bankHolder: "Camille Martin", lastReminderAt: null },
      { id: "demo-out-2", direction: "outgoing", amountMinor: 800, currency: "EUR", eventTitle: "Barbecue de fin d’été", personName: "Jules", iban: "BE71096123456769", bankHolder: "Jules Martin", lastReminderAt: null },
      { id: "demo-in-1", direction: "incoming", amountMinor: 800, currency: "EUR", eventTitle: "Taxi du retour", personName: "Lucas", iban: null, bankHolder: null, lastReminderAt: null },
    ] : debts;
    const outgoing = visibleDebts.filter((debt) => debt.direction === "outgoing");
    const incoming = visibleDebts.filter((debt) => debt.direction === "incoming");
    const netMinor = incoming.reduce((sum, debt) => sum + debt.amountMinor, 0) - outgoing.reduce((sum, debt) => sum + debt.amountMinor, 0);
    const makePerson = (debt: Debt, index: number): Participant => ({ id: debt.id, name: debt.personName, initials: debt.personName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(), color: ["mint", "blue", "peach", "pink"][index % 4] });
    return (
      <section className="page-stack balances-page">
        <header className="page-title-row"><div><p className="mini-eyebrow purple">APRÈS LA FÊTE</p><h1>Tes soldes</h1></div></header>
        <article className="balance-summary"><p>Ton solde global</p><strong>{netMinor >= 0 ? "+ " : "− "}{money.format(Math.abs(netMinor) / 100)}</strong><span>{visibleDebts.length ? "Uniquement les remboursements encore ouverts" : "Tout est réglé"}</span></article>
        {visibleDebts.length === 0 ? <div className="empty-card"><CheckCircle2 size={25} /><div><strong>Aucune dette en attente</strong><small>Les soldes apparaîtront ici après la fin d’une soirée.</small></div></div> : <div className="balance-columns">
          <section><header className="subsection-title"><h2>Tu dois</h2><span className="count-badge">{outgoing.length}</span></header>{outgoing.map((debt, index) => <DebtCard key={debt.id} person={makePerson(debt, index)} amount={debt.amountMinor / 100} event={debt.eventTitle} actionLabel={debt.paymentPending ? "Envoyé" : "Rembourser"} disabled={debt.paymentPending} onPay={() => { setSelectedDebt(debt); setSheet("payment"); }} />)}</section>
          <section><header className="subsection-title"><h2>On te doit</h2><span className="count-badge green">{incoming.length}</span></header>{incoming.map((debt, index) => <DebtCard key={debt.id} person={makePerson(debt, index + 2)} amount={debt.amountMinor / 100} event={debt.eventTitle} incoming actionLabel={debt.paymentPending ? "Confirmer" : "Rappeler"} onPay={() => demoMode ? notify("Rappel envoyé à Lucas — prochain rappel dans 72 h") : debt.paymentPending ? confirmDebt(debt) : remindDebt(debt)} />)}</section>
        </div>}
        <p className="privacy-note"><LockKeyhole size={14} /> Les soldes restent disponibles même après la suppression d’une soirée.</p>
      </section>
    );
  }

  function renderProfile() {
    const profileName = demoMode ? "Elann Fraiture" : profile?.displayName || userName;
    const profileEmail = demoMode ? "elann@example.com" : profile?.email || sessionQuery.data?.user.email || "";
    return (
      <section className="page-stack profile-page">
        <header className="page-title-row"><div><p className="mini-eyebrow purple">TON COMPTE</p><h1>Profil</h1></div><button className="round-button quiet"><Settings size={20} /></button></header>
        <div className="profile-hero"><div className="profile-avatar-wrap">{profile?.avatarUrl ? <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="profile-avatar-image" src={profile.avatarUrl} alt={profileName} />
        </> : <span className="person-avatar peach avatar-large">{profileName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span>}<label aria-label="Modifier la photo"><Camera size={15} /><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadAvatar(event.target.files?.[0])} /></label></div><div><h2>{profileName}</h2><p>{profileEmail}</p></div><span className="role-pill">Membre</span></div>
        <form className="profile-form" key={`${profileName}-${profile?.ibanLast4 || "new"}`} onSubmit={saveProfile}>
          <div className="form-section"><header><div><h2>Informations</h2><p>Le nom est partagé avec la bande. Tes coordonnées restent privées.</p></div><Pencil size={18} /></header>
            <label className="field"><span>Nom complet</span><input name="displayName" defaultValue={profileName} autoComplete="name" required /></label>
            <label className="field"><span>Adresse</span><input name="address" defaultValue={demoMode ? "Rue de la Paix 24, 1050 Ixelles" : ""} placeholder="Ajouter ou remplacer l’adresse" autoComplete="street-address" /></label>
            <label className="field"><span>IBAN</span><input name="iban" defaultValue={demoMode ? "BE68 5390 0754 7034" : ""} placeholder={profile?.ibanLast4 ? `IBAN enregistré ···· ${profile.ibanLast4}` : "BE00 0000 0000 0000"} autoComplete="off" /></label>
            <p className="field-help"><ShieldCheck size={14} /> L’IBAN et l’adresse sont chiffrés avant stockage.</p>
          </div>
          <div className="form-section"><header><div><h2>Notifications</h2><p>Des rappels utiles, jamais en boucle.</p></div><Bell size={18} /></header>
            <ToggleRow label="Messages de mes soirées" detail="Notifications dans l’app" defaultChecked />
            <ToggleRow label="Rappels de remboursement" detail="E-mail au maximum tous les 3 jours" defaultChecked />
            <ToggleRow label="Résumé avant la soirée" detail="Checklist et choses à amener" defaultChecked />
          </div>
          <button className="button button-purple full-button" type="submit"><Check size={18} /> Enregistrer</button>
        </form>
        <button className="logout-button" onClick={signOut}><LogOut size={18} /> Se déconnecter</button>
      </section>
    );
  }

  function renderEvent() {
    return (
      <section className="event-page">
        <header className="event-header">
          <button className="round-button glass" onClick={() => navigate("home")} aria-label="Retour"><ArrowLeft size={20} /></button>
          <div className="event-header-actions"><button className="round-button glass" onClick={shareParty} aria-label="Partager"><Share2 size={19} /></button><button className="round-button glass" aria-label="Plus d’options"><MoreHorizontal size={20} /></button></div>
          <div className="event-header-copy"><span className="live-pill"><i /> {activeParty.dateLabel.toUpperCase()}</span><p>{activeParty.subtitle}</p><h1>{activeParty.title}</h1><div><span><Clock3 size={15} /> {activeParty.time}</span><span><MapPin size={15} /> {activeParty.place}</span><span><Users size={15} /> {activeParty.participants}</span></div></div>
        </header>

        <nav className="event-tabs" aria-label="Sections de la soirée">
          <EventTabButton active={tab === "organise"} onClick={() => setTab("organise")} icon={<ListChecks size={18} />} label="Organiser" />
          <EventTabButton active={tab === "chat"} onClick={() => setTab("chat")} icon={<MessageCircle size={18} />} label="Chat" badge="3" />
          <EventTabButton active={tab === "expenses"} onClick={() => setTab("expenses")} icon={<Euro size={18} />} label="Dépenses" />
          <EventTabButton active={tab === "photos"} onClick={() => setTab("photos")} icon={<Camera size={18} />} label="Photos" />
        </nav>

        <div className="event-content">
          {tab === "organise" && renderOrganiseTab()}
          {tab === "chat" && renderChatTab()}
          {tab === "expenses" && renderExpensesTab()}
          {tab === "photos" && renderPhotosTab()}
        </div>
      </section>
    );
  }

  function renderOrganiseTab() {
    return (
      <div className="event-grid">
        <div className="event-main-column">
          <section className="event-info-strip"><button onClick={() => notify(activeParty.address)}><span className="soft-icon purple-bg"><MapPin size={20} /></span><span><small>Adresse</small><strong>{activeParty.address}</strong></span><ChevronRight size={18} /></button><button onClick={shareParty}><span className="soft-icon lime-bg"><Share2 size={20} /></span><span><small>Invitation</small><strong>{activeParty.approval ? "Validation par l’orga" : "Accès direct"}</strong></span><ChevronRight size={18} /></button></section>

          <section className="event-section">
            <header className="section-heading compact"><div><p className="mini-eyebrow muted">RÉPARTITION LIBRE</p><h2>On s’organise</h2></div><button className="round-button quiet small-round" onClick={() => setSheet("module")}><Plus size={18} /></button></header>
            <div className="module-list">
              {demoMode ? <><ModuleCard icon={<CarFront size={21} />} color="lavender" title="Voitures" summary="3 voitures · 2 places libres" expanded={expandedModule === "car"} onClick={() => setExpandedModule(expandedModule === "car" ? "" : "car")}>
                <div className="choice-list">
                  <ChoiceRow title="Voiture de Lucas" detail="Départ Flagey · 19:00" meta={carChoice === "lucas" ? "1 place libre" : "2 places libres"} selected={carChoice === "lucas"} onClick={() => setCarChoice(carChoice === "lucas" ? null : "lucas")} />
                  <ChoiceRow title="Voiture de Marie" detail="Départ Uccle · 19:15" meta="Complet" disabled selected={false} onClick={() => {}} />
                </div>
              </ModuleCard>
              <ModuleCard icon={<GlassWater size={21} />} color="coral" title="À boire & manger" summary="8 éléments · 5 attribués" expanded={expandedModule === "bring"} onClick={() => setExpandedModule(expandedModule === "bring" ? "" : "bring")}>
                <div className="tag-choices">{["Glaçons", "Bières", "Softs", "Chips", "Dessert"].map((item) => <button key={item} className={bringChoice.includes(item) ? "tag-choice selected" : "tag-choice"} onClick={(event) => { event.stopPropagation(); setBringChoice((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item]); }}>{bringChoice.includes(item) && <Check size={13} />}{item}</button>)}</div>
              </ModuleCard>
              <ModuleCard icon={<BedDouble size={21} />} color="mint" title="Où dormir" summary="6 couchages · 1 place libre" expanded={expandedModule === "sleep"} onClick={() => setExpandedModule(expandedModule === "sleep" ? "" : "sleep")}>
                <div className="choice-list"><ChoiceRow title="Canapé chez Camille" detail="À 2 min de la soirée" meta={sleepChoice === "camille" ? "Réservé pour toi" : "1 place"} selected={sleepChoice === "camille"} onClick={() => setSleepChoice(sleepChoice === "camille" ? null : "camille")} /></div>
              </ModuleCard></> : partyModules.map((module) => {
                const items = moduleItems.filter((item) => item.moduleId === module.id);
                const icon = module.templateSlug === "cars" ? <CarFront size={21} /> : module.templateSlug === "sleep" ? <BedDouble size={21} /> : module.templateSlug === "bring" ? <GlassWater size={21} /> : <ListChecks size={21} />;
                const color = module.templateSlug === "cars" ? "lavender" : module.templateSlug === "sleep" ? "mint" : module.templateSlug === "bring" ? "coral" : "yellow";
                return <ModuleCard key={module.id} icon={icon} color={color} title={module.title} summary={`${items.length} option${items.length > 1 ? "s" : ""}`} expanded={expandedModule === module.id} onClick={() => setExpandedModule(expandedModule === module.id ? "" : module.id)}>
                  <div className="choice-list">{items.map((item) => { const full = item.capacity != null && item.selectedQuantity >= item.capacity && !item.selectedByMe; return <ChoiceRow key={item.id} title={item.title} detail={item.selectedBy || item.description || "Personne pour le moment"} meta={item.capacity == null ? `${item.selectedQuantity} inscrit${item.selectedQuantity > 1 ? "s" : ""}` : `${Math.max(0, item.capacity - item.selectedQuantity)} libre${item.capacity - item.selectedQuantity > 1 ? "s" : ""}`} selected={Boolean(item.selectedByMe)} disabled={full} onClick={() => toggleModuleItem(module, item)} />; })}</div>
                  <button className="link-button module-add-item" onClick={(event) => { event.stopPropagation(); addModuleItem(module); }}><Plus size={15} /> Ajouter une option</button>
                </ModuleCard>;
              })}
              {!demoMode && partyModules.length === 0 && <div className="empty-card"><PackagePlus size={22} /><div><strong>Aucun espace encore</strong><small>Ajoute voitures, couchages, choses à amener ou un sondage libre.</small></div></div>}
            </div>
          </section>

          <section className="event-section checklist-section">
            <header className="section-heading compact"><div><p className="mini-eyebrow muted">CHECKLIST PARTAGÉE</p><h2>À faire</h2></div><button className="link-button" onClick={addTask}><Plus size={15} /> Ajouter</button></header>
            <div className="task-list">{tasks.map((task) => <div className={`task-row ${task.done ? "done" : ""}`} key={task.id}><button className="task-check" onClick={() => toggleTaskDone(task.id)} aria-label={task.done ? "Marquer comme non terminée" : "Marquer comme terminée"}>{task.done && <Check size={15} />}</button><div><strong>{task.label}</strong><small>{task.owner ? `${task.owner} s’en charge` : "Personne ne s’est encore inscrit"}</small></div><button className={task.owner?.split(", ").includes(userName) ? "claim-button selected" : "claim-button"} onClick={() => toggleTask(task.id)}>{task.owner?.split(", ").includes(userName) ? "C’est moi" : task.owner ? task.owner : "Je prends"}</button></div>)}</div>
          </section>
        </div>

        <aside className="event-side-column">
          <section className="participant-card"><header><div><p className="mini-eyebrow muted">LA BANDE</p><h2>{activeParty.participants} participant{activeParty.participants > 1 ? "s" : ""}</h2></div><ChevronRight size={18} /></header><div className="participant-preview">{(demoMode ? participants : eventMembers.filter((member) => member.status === "active").slice(0, 5).map((member, index) => ({ id: member.id, name: member.name, initials: member.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(), color: ["peach", "mint", "blue", "pink", "yellow"][index % 5] }))).map((person) => <Avatar key={person.id} person={person} />)}</div>{canManageMembers && eventMembers.filter((member) => member.status === "pending").map((member) => <div className="pending-member" key={member.id}><strong>{member.name}</strong><span><button onClick={() => reviewMember(member.id, "decline")} aria-label={`Refuser ${member.name}`}><X size={15} /></button><button onClick={() => reviewMember(member.id, "approve")} aria-label={`Accepter ${member.name}`}><Check size={15} /></button></span></div>)}<p>{demoMode ? "Zoé attend encore ta validation." : canManageMembers ? "Les nouvelles demandes apparaissent ici." : "Participants admis dans cette soirée."}</p></section>
          <section className="expiry-card"><Clock3 size={20} /><div><strong>Éphémère par choix</strong><p>La soirée sera supprimée {activeParty.expiry === "Immédiate" ? "dès sa fin" : `${activeParty.expiry} après sa fin`}. Les dettes ouvertes restent.</p></div></section>
        </aside>
      </div>
    );
  }

  function renderChatTab() {
    return (
      <section className="chat-panel">
        <header className="chat-header"><div className="avatar-stack">{participants.slice(1, Math.min(activeParty.participants, 4)).map((person) => <Avatar key={person.id} person={person} size="small" />)}</div><div><strong>Chat de la soirée</strong><span><i /> {activeParty.participants} membre{activeParty.participants > 1 ? "s" : ""}</span></div></header>
        <div className="message-list" aria-live="polite"><div className="day-divider"><span>Aujourd’hui</span></div>{messages.map((message) => <div className={message.mine ? "message-row mine" : "message-row"} key={message.id}>{!message.mine && <span className={`person-avatar ${message.color} avatar-small`}>{message.initials}</span>}<div className="message-block"><span>{message.author} · {message.time}</span><p>{message.text}</p></div></div>)}</div>
        <form className="chat-composer" onSubmit={submitMessage}><button type="button" className="round-button quiet" aria-label="Ajouter une pièce jointe"><Plus size={20} /></button><label><span className="sr-only">Écrire un message</span><input value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} placeholder="Écrire à la bande…" /></label><button className="send-button" type="submit" aria-label="Envoyer"><Send size={18} /></button></form>
      </section>
    );
  }

  function renderExpensesTab() {
    return (
      <div className="expenses-layout">
        <section className="expenses-main">
          <article className="expense-summary"><div><p>Dépensé pour cette soirée</p><strong>{money.format(totalExpenses)}</strong><span>{expenses.length} dépenses · {activeParty.participants} personnes</span></div><button className="button button-light" onClick={() => setSheet("expense")}><Plus size={18} /> Ajouter</button></article>
          <header className="section-heading compact"><h2>Dépenses</h2><button className="filter-button">Toutes <ChevronDown size={15} /></button></header>
          <div className="expense-list">{expenses.map((expense) => <ExpenseRow key={expense.id} expense={expense} />)}</div>
        </section>
        <aside className="personal-balance"><p>Ton solde dans cette soirée</p><strong className="positive">{demoMode ? "+ 5,17 €" : money.format(0)}</strong><span>{demoMode ? "Tu dois recevoir" : "Calculé à la clôture"}</span>{demoMode && <><div className="balance-detail"><span>Lucas te doit</span><strong>8,00 €</strong></div><div className="balance-detail"><span>Tu dois à Camille</span><strong>2,83 €</strong></div></>}<button className="button button-soft full-button" onClick={() => navigate("balances")}>Voir tous les soldes</button></aside>
      </div>
    );
  }

  function renderPhotosTab() {
    return (
      <section className="photos-panel">
        <header className="photos-heading"><div><p className="mini-eyebrow muted">GALERIE ÉPHÉMÈRE</p><h2>Les souvenirs</h2><p>Les photos suivent la même durée de vie que la soirée.</p></div><label className="button button-dark upload-button"><ImagePlus size={18} /> Ajouter<input type="file" accept="image/*" multiple onChange={(event) => uploadPhotos(event.target.files)} /></label></header>
        <div className="photo-grid">
          {photos.map((src, index) => (
            <figure className="photo-item uploaded" key={src}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Souvenir ajouté ${index + 1}`} />
              <figcaption>Ajoutée par toi</figcaption>
            </figure>
          ))}
          {demoMode && <><figure className="photo-item photo-gradient-one"><span>CM</span><figcaption>Camille · il y a 4 min</figcaption></figure><figure className="photo-item photo-gradient-two tall"><span>LC</span><figcaption>Lucas · il y a 8 min</figcaption></figure><figure className="photo-item photo-gradient-three"><span>MR</span><figcaption>Marie · il y a 12 min</figcaption></figure></>}
          <label className="photo-add"><ImagePlus size={28} /><strong>Ajouter des photos</strong><span>JPG, PNG ou HEIC · 12 Mo max</span><input type="file" accept="image/*" multiple onChange={(event) => uploadPhotos(event.target.files)} /></label>
        </div>
      </section>
    );
  }

  if (!demoMode && sessionQuery.isPending) return <AppLoading />;
  if (!demoMode && !sessionQuery.data?.user) return <AuthRequired inviteToken={inviteToken} />;
  if (!demoMode && !remoteLoaded) return <AppLoading />;
  if (!demoMode && loadError && parties.length === 0 && inviteState !== "pending") return <AppError message={loadError} />;

  const currentInitials = userName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <main className="app-frame">
      <aside className="desktop-sidebar">
        <Logo />
        <nav>
          <SideNavButton active={view === "home"} icon={<Home size={20} />} label="Accueil" onClick={() => navigate("home")} />
          <SideNavButton active={view === "events" || view === "event"} icon={<CalendarDays size={20} />} label="Soirées" onClick={() => navigate("events")} />
          <SideNavButton active={view === "balances"} icon={<CircleDollarSign size={20} />} label="Soldes" onClick={() => navigate("balances")} />
        </nav>
        <div className="sidebar-bottom"><button className="mini-profile" onClick={() => navigate("profile")}><span className="person-avatar peach avatar-small">{currentInitials}</span><span><strong>{userName.split(" ")[0]}</strong><small>Voir le profil</small></span><ChevronRight size={16} /></button></div>
      </aside>

      <div className="app-stage">
        {view !== "event" && <header className="mobile-topbar"><button className="logo-button" onClick={() => navigate("home")}><Logo /></button><button className="avatar-button" onClick={() => navigate("profile")} aria-label="Ouvrir mon profil"><span className="person-avatar peach avatar-small">{currentInitials}</span></button></header>}
        <div className={view === "event" ? "app-content event-content-wrap" : "app-content"}>
          {view === "home" && renderHome()}
          {view === "events" && renderEvents()}
          {view === "event" && renderEvent()}
          {view === "balances" && renderBalances()}
          {view === "profile" && renderProfile()}
        </div>
      </div>

      <nav className="mobile-nav" aria-label="Navigation principale">
        <MobileNavButton active={view === "home"} icon={<Home size={21} />} label="Accueil" onClick={() => navigate("home")} />
        <MobileNavButton active={view === "events" || (view === "event" && tab === "organise")} icon={<CalendarDays size={21} />} label="Soirées" onClick={() => navigate("events")} />
        <button className="mobile-create" onClick={() => setSheet("create")} aria-label="Créer une soirée"><Plus size={27} /></button>
        <MobileNavButton active={view === "event" && tab === "chat"} icon={<MessageCircle size={21} />} label="Chat" onClick={() => parties.length ? openParty(activeParty.id, "chat") : notify("Crée d’abord une soirée")} />
        <MobileNavButton active={view === "balances"} icon={<ReceiptText size={21} />} label="Soldes" onClick={() => navigate("balances")} />
      </nav>

      {sheet === "create" && <SheetPanel title="Créer une soirée" eyebrow="C’EST PARTI" onClose={() => setSheet(null)}><CreatePartyForm onSubmit={submitParty} /></SheetPanel>}
      {sheet === "expense" && <SheetPanel title="Ajouter une dépense" eyebrow={activeParty.title} onClose={() => setSheet(null)}><ExpenseForm onSubmit={submitExpense} people={financeParticipants.length ? financeParticipants : participants.map((person) => ({ id: person.id, userId: person.id, name: person.name }))} defaultPayerId={currentFinanceParticipantId || (demoMode ? participants[0].id : financeParticipants[0]?.id || "")} /></SheetPanel>}
      {sheet === "module" && <SheetPanel title="Ajouter un espace" eyebrow="MODÈLES OU SUR-MESURE" onClose={() => setSheet(null)}><ModulePicker onAdd={addPartyModule} /></SheetPanel>}
      {sheet === "payment" && <PaymentSheet debt={selectedDebt} onClose={() => setSheet(null)} onPaid={() => selectedDebt ? markDebtPaid(selectedDebt) : (setSheet(null), notify("Remboursement marqué comme payé"))} />}
      {sheet === "share" && <SheetPanel title="Inviter la bande" onClose={() => setSheet(null)}><button onClick={shareParty}>Partager</button></SheetPanel>}
      {inviteState === "pending" && <div className="toast" role="status"><Clock3 size={18} /> Demande envoyée à l’organisateur</div>}
      {toast && <div className="toast" role="status"><CheckCircle2 size={18} /> {toast}</div>}
    </main>
  );
}

function AppLoading() {
  return <main className="app-loading" aria-busy="true"><Logo /><span className="loading-orbit" /><p>On rassemble la bande…</p></main>;
}

function AuthRequired({ inviteToken }: { inviteToken: string }) {
  const href = inviteToken ? `/connexion?join=${encodeURIComponent(inviteToken)}` : "/connexion";
  return <main className="auth-required"><Logo /><div><p className="mini-eyebrow purple">ESPACE PRIVÉ</p><h1>{inviteToken ? "Connecte-toi pour rejoindre la soirée" : "Ta bande t’attend"}</h1><p>Google ou un lien magique par e-mail, sans mot de passe.</p><Link className="button button-purple" href={href}>Se connecter</Link><Link className="demo-link" href="/?demo=1">Voir la démo</Link></div></main>;
}

function AppError({ message }: { message: string }) {
  return <main className="auth-required"><Logo /><div><p className="mini-eyebrow purple">OUPS</p><h1>Impossible d’ouvrir Bande</h1><p>{message}</p><button className="button button-purple" onClick={() => window.location.reload()}>Réessayer</button></div></main>;
}

function PartyRow({ party, onOpen }: { party: Party; onOpen: () => void }) {
  return <button className="party-row" onClick={onOpen}><span className="date-tile"><strong>{party.dateShort.split(" ")[0]}</strong><small>{party.dateShort.split(" ").slice(1).join(" ")}</small></span><span className="party-row-copy"><strong>{party.title}</strong><small>{party.subtitle} · {party.participants} participants</small></span><ChevronRight size={19} /></button>;
}

function SideNavButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return <button className={active ? "side-nav-button active" : "side-nav-button"} onClick={onClick}>{icon}<span>{label}</span></button>;
}

function MobileNavButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return <button className={active ? "mobile-nav-button active" : "mobile-nav-button"} onClick={onClick}>{icon}<span>{label}</span></button>;
}

function EventTabButton({ active, icon, label, badge, onClick }: { active: boolean; icon: ReactNode; label: string; badge?: string; onClick: () => void }) {
  return <button className={active ? "event-tab-button active" : "event-tab-button"} onClick={onClick}>{icon}<span>{label}</span>{badge && <i>{badge}</i>}</button>;
}

function ModuleCard({ icon, color, title, summary, expanded, onClick, children }: { icon: ReactNode; color: string; title: string; summary: string; expanded: boolean; onClick: () => void; children: ReactNode }) {
  return <article className={expanded ? "module-card expanded" : "module-card"}><button className="module-card-head" onClick={onClick}><span className={`soft-icon ${color}`}>{icon}</span><span><strong>{title}</strong><small>{summary}</small></span><ChevronDown size={18} /></button>{expanded && <div className="module-card-body">{children}</div>}</article>;
}

function ChoiceRow({ title, detail, meta, selected, disabled = false, onClick }: { title: string; detail: string; meta: string; selected: boolean; disabled?: boolean; onClick: () => void }) {
  return <button className={selected ? "choice-row selected" : "choice-row"} onClick={(event) => { event.stopPropagation(); onClick(); }} disabled={disabled}><span className="choice-radio">{selected && <Check size={13} />}</span><span><strong>{title}</strong><small>{detail}</small></span><em>{meta}</em></button>;
}

function ExpenseRow({ expense }: { expense: Expense }) {
  const icon = expense.icon === "car" ? <CarFront size={19} /> : expense.icon === "home" ? <Home size={19} /> : <GlassWater size={19} />;
  return <article className="expense-row"><span className={`expense-icon ${expense.icon}`}>{icon}</span><span><strong>{expense.label}</strong><small>Payé par {expense.payer} · ÷ {expense.splitCount}</small></span><strong>{money.format(expense.amount)}</strong></article>;
}

function DebtCard({ person, amount, event, incoming = false, actionLabel, disabled = false, onPay }: { person: Participant; amount: number; event: string; incoming?: boolean; actionLabel: string; disabled?: boolean; onPay: () => void }) {
  return <article className="debt-card"><Avatar person={person} /><div><strong>{person.name}</strong><small>{event}</small></div><span className={incoming ? "debt-amount incoming" : "debt-amount"}>{incoming ? "+ " : "− "}{money.format(amount)}</span><div className="debt-actions"><button className={incoming ? "small-button" : "small-button dark"} onClick={onPay} disabled={disabled}>{actionLabel}</button></div></article>;
}

function ToggleRow({ label, detail, defaultChecked }: { label: string; detail: string; defaultChecked?: boolean }) {
  const id = `toggle-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return <div className="toggle-row"><label htmlFor={id}><strong>{label}</strong><small>{detail}</small></label><input id={id} type="checkbox" defaultChecked={defaultChecked} /><label className="toggle-switch" htmlFor={id}><span className="sr-only">Activer ou désactiver {label}</span></label></div>;
}

function CreatePartyForm({ onSubmit }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [templates, setTemplates] = useState(["Voitures", "À amener", "Où dormir"]);
  return <form className="sheet-form" onSubmit={onSubmit}>
    {templates.map((template) => <input key={template} type="hidden" name="templates" value={{ "Voitures": "cars", "À amener": "bring", "Où dormir": "sleep", "Votes": "poll", "+ Libre": "poll" }[template]} />)}
    <label className="field"><span>Nom de la soirée</span><input name="title" placeholder="Ex. Anniversaire de Jules" required /></label>
    <div className="two-fields"><label className="field"><span>Date</span><input type="date" name="date" required /></label><label className="field"><span>Heure</span><input type="time" name="time" defaultValue="20:00" required /></label></div>
    <label className="field"><span>Durée prévue</span><select name="durationHours" defaultValue="6"><option value="2">2 heures</option><option value="4">4 heures</option><option value="6">6 heures</option><option value="8">8 heures</option><option value="12">12 heures</option><option value="24">24 heures</option></select></label>
    <div className="two-fields"><label className="field"><span>Ville / quartier</span><input name="place" placeholder="Saint-Gilles" /></label><label className="field"><span>Adresse précise</span><input name="address" placeholder="Rue et numéro" /></label></div>
    <fieldset className="form-group"><legend>Espaces à préparer</legend><div className="template-picker">{["Voitures", "À amener", "Où dormir", "Votes", "+ Libre"].map((item) => <button type="button" key={item} className={templates.includes(item) ? "template-chip selected" : "template-chip"} onClick={() => setTemplates((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item])}>{templates.includes(item) && <Check size={14} />}{item}</button>)}</div></fieldset>
    <fieldset className="form-group"><legend>Après la fin</legend><div className="segment-control"><label><input type="radio" name="expiry" value="Immédiate" /><span>Instant</span></label><label><input type="radio" name="expiry" value="24 h" defaultChecked /><span>24 h</span></label><label><input type="radio" name="expiry" value="48 h" /><span>48 h</span></label></div><p>Le chat, les photos et l’organisation seront supprimés. Les dettes ouvertes seront conservées.</p></fieldset>
    <div className="check-row"><input id="approval" type="checkbox" name="approval" defaultChecked /><label htmlFor="approval"><strong>Valider les nouveaux participants</strong><small>Tu acceptes chaque personne qui utilise le lien.</small></label></div>
    <button className="button button-purple full-button" type="submit"><Sparkles size={18} /> Créer et obtenir le lien</button>
  </form>;
}

function ExpenseForm({ onSubmit, people, defaultPayerId }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; people: FinanceParticipant[]; defaultPayerId: string }) {
  const [method, setMethod] = useState<"equal" | "exact" | "shares" | "percentage">("equal");
  return <form className="sheet-form" onSubmit={onSubmit}>
    <label className="field"><span>Pour quoi ?</span><input name="label" placeholder="Ex. Courses apéro" required /></label>
    <label className="field money-field"><span>Montant</span><input name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required /><em>€</em></label>
    <label className="field"><span>Payé par</span><select name="payer" defaultValue={defaultPayerId}>{people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
    <fieldset className="form-group"><legend>Répartition</legend><div className="split-options four-options">
      {[
        { value: "equal", label: "Égale", detail: "Même montant", icon: <Users size={18} /> },
        { value: "exact", label: "Montants", detail: "En euros", icon: <Euro size={18} /> },
        { value: "shares", label: "Parts", detail: "1×, 2×…", icon: <PackagePlus size={18} /> },
        { value: "percentage", label: "%", detail: "Pourcentage", icon: <CircleDollarSign size={18} /> },
      ].map((option) => <label key={option.value}><input type="radio" name="split" value={option.value} checked={method === option.value} onChange={() => setMethod(option.value as typeof method)} /><span>{option.icon}<strong>{option.label}</strong><small>{option.detail}</small></span></label>)}
    </div></fieldset>
    <fieldset className="form-group participant-split"><legend>Pour qui ?</legend>{people.map((person) => <label key={person.id}><input type="checkbox" name={`include-${person.id}`} defaultChecked /><span>{person.name}</span>{method !== "equal" && <input aria-label={`${method} pour ${person.name}`} name={`value-${person.id}`} type="number" min={method === "exact" ? "0" : "1"} step={method === "exact" || method === "percentage" ? "0.01" : "1"} defaultValue={method === "shares" ? "1" : ""} required />}{method === "exact" && <em>€</em>}{method === "percentage" && <em>%</em>}</label>)}</fieldset>
    <button className="button button-purple full-button" type="submit"><Check size={18} /> Ajouter la dépense</button>
  </form>;
}

function ModulePicker({ onAdd }: { onAdd: (label: string) => void }) {
  return <div className="module-picker"><p>Commence avec un modèle, puis renomme les champs comme tu veux.</p>{[
    { label: "Voitures", detail: "Conducteurs, départs et nombre de places", icon: <CarFront size={21} />, color: "lavender" },
    { label: "À amener", detail: "Boissons, nourriture ou matériel", icon: <GlassWater size={21} />, color: "coral" },
    { label: "Où dormir", detail: "Lieux, couchages et réservations", icon: <BedDouble size={21} />, color: "mint" },
    { label: "Espace libre", detail: "Tes propres options et capacités", icon: <Plus size={21} />, color: "yellow" },
  ].map((item) => <button key={item.label} onClick={() => onAdd(item.label)}><span className={`soft-icon ${item.color}`}>{item.icon}</span><span><strong>{item.label}</strong><small>{item.detail}</small></span><ChevronRight size={18} /></button>)}</div>;
}

function PaymentSheet({ debt, onClose, onPaid }: { debt: Debt | null; onClose: () => void; onPaid: () => void }) {
  const iban = debt?.iban || "";
  const holder = debt?.bankHolder || debt?.personName || "Bénéficiaire";
  const amount = (debt?.amountMinor || 1850) / 100;
  const reference = `BANDE-${debt?.id.slice(0, 8) || "APERO"}`;
  const epc = iban ? ["BCD", "002", "1", "SCT", "", holder, iban, `EUR${amount.toFixed(2)}`, "", reference, `Bande - ${debt?.eventTitle || "Soirée"}`, ""].join("\n") : "Coordonnées bancaires manquantes";
  return <SheetPanel title={`Rembourser ${debt?.personName || "Camille"}`} eyebrow={money.format(amount)} onClose={onClose}><div className="payment-content"><div className="qr-card"><QRCodeSVG value={epc} size={176} level="M" bgColor="#fffdf9" fgColor="#211c2a" /><span><QrCode size={15} /> {iban ? "À scanner depuis une app bancaire compatible" : "Le bénéficiaire doit encore renseigner son IBAN"}</span></div><div className="payment-details"><span><small>Bénéficiaire</small><strong>{holder}</strong></span><span><small>IBAN</small><strong>{iban ? `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}` : "Non renseigné"}</strong></span><button disabled={!iban} onClick={async () => { await navigator.clipboard?.writeText(iban); }}><Copy size={16} /> Copier l’IBAN</button></div><p className="payment-help"><CreditCard size={16} /> Il n’existe pas de lien universel pour toutes les banques. Le QR EPC prépare un virement SEPA compatible.</p><button className="button button-purple full-button" onClick={onPaid} disabled={!iban}><Check size={18} /> J’ai effectué le virement</button></div></SheetPanel>;
}
