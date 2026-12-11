import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Scissors,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { supabase } from "../supabase.js";
import "./admin.css";

const pageItems = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "appointments", label: "Appointments", icon: CalendarDays },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "customers", label: "Customers", icon: Users },
  { id: "services", label: "Services", icon: Scissors },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

const appointmentStatuses = ["pending", "confirmed", "completed", "cancelled", "rejected"];
const appointmentSelect = "id,full_name,phone,email,service_id,appointment_date,appointment_time,duration_minutes,status,created_at,updated_at,notes";
const serviceSelect = "id,name,description,price,duration,image,active,sort_order,created_at";

function localDateString(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function parseDate(dateString) {
  return new Date(`${dateString}T12:00:00Z`);
}

function dateString(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function addDays(dateStringValue, days) {
  const date = parseDate(dateStringValue);
  date.setUTCDate(date.getUTCDate() + days);
  return dateString(date);
}

function formatDate(value, options = { day: "numeric", month: "short", year: "numeric" }) {
  if (!value) return "â€”";
  return new Intl.DateTimeFormat("en-ZA", {
    ...options,
    timeZone: "Africa/Johannesburg",
  }).format(parseDate(value));
}

function formatTime(value) {
  return typeof value === "string" ? value.slice(0, 5) : "â€”";
}

function formatMoney(value) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 2 }).format(amount)
    : "â€”";
}

function startOfWeek(value) {
  const date = parseDate(value);
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - mondayOffset);
  return dateString(date);
}

function calendarDates(cursor, view) {
  if (view === "day") return [cursor];
  if (view === "week") return Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(cursor), index));

  const monthDate = parseDate(cursor);
  const first = new Date(Date.UTC(monthDate.getUTCFullYear(), monthDate.getUTCMonth(), 1, 12));
  const offset = (first.getUTCDay() + 6) % 7;
  first.setUTCDate(first.getUTCDate() - offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(first);
    date.setUTCDate(first.getUTCDate() + index);
    return dateString(date);
  });
}

function changeCalendarCursor(cursor, view, direction) {
  if (view === "day") return addDays(cursor, direction);
  if (view === "week") return addDays(cursor, direction * 7);
  const date = parseDate(cursor);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + direction);
  return dateString(date);
}

function appointmentEnd(appointment, service) {
  const duration = Number(appointment.duration_minutes ?? service?.duration);
  if (!Number.isFinite(duration) || duration <= 0) return "";
  const [hours, minutes] = formatTime(appointment.appointment_time).split(":").map(Number);
  const end = hours * 60 + minutes + duration;
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

function timestampDate(value) {
  if (!value) return "";
  return localDateString(new Date(value));
}

function trendSeries(appointments, period) {
  const today = parseDate(localDateString());
  if (period === "week") {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setUTCDate(today.getUTCDate() - 6 + index);
      const key = dateString(date);
      return {
        key,
        label: new Intl.DateTimeFormat("en-ZA", { weekday: "short", timeZone: "Africa/Johannesburg" }).format(date),
        value: appointments.filter((item) => timestampDate(item.created_at) === key).length,
      };
    });
  }

  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5 + index, 1, 12));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: new Intl.DateTimeFormat("en-ZA", { month: "short", timeZone: "Africa/Johannesburg" }).format(date),
      value: appointments.filter((item) => timestampDate(item.created_at).slice(0, 7) === key).length,
    };
  });
}

async function fetchAllAppointments() {
  const pageSize = 500;
  const records = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("appointments")
      .select(appointmentSelect)
      .order("appointment_date", { ascending: false })
      .order("appointment_time", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    records.push(...(data ?? []));
    if (!data || data.length < pageSize) return records;
  }
}

async function fetchServices() {
  const { data, error } = await supabase
    .from("services")
    .select(serviceSelect)
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return data ?? [];
}

function StatCard({ label, value, icon: Icon, tone }) {
  return <article className={`ba-stat-card ba-stat-card--${tone}`}>
    <span className="ba-stat-icon"><Icon size={19} /></span>
    <span className="ba-stat-label">{label}</span>
    <strong>{value}</strong>
  </article>;
}

function StatusBadge({ status }) {
  return <span className={`ba-status ba-status--${status}`}>{status}</span>;
}

function TrendChart({ data, title, caption }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return <section className="ba-panel ba-trend-panel">
    <div className="ba-panel-heading">
      <div><h2>{title}</h2><p>{caption}</p></div>
    </div>
    <div className="ba-chart" role="img" aria-label={`${title}: ${data.map((item) => `${item.label} ${item.value}`).join(", ")}`}>
      {data.map((item) => <div className="ba-chart-column" key={item.key}>
        <span className="ba-chart-value">{item.value}</span>
        <div className="ba-chart-track"><i style={{ height: `${Math.max(4, (item.value / max) * 100)}%` }} /></div>
        <span className="ba-chart-label">{item.label}</span>
      </div>)}
    </div>
  </section>;
}

function EmptyState({ title, copy }) {
  return <div className="ba-empty-state">
    <span><CalendarDays size={21} /></span>
    <strong>{title}</strong>
    <p>{copy}</p>
  </div>;
}

export default function AdminDashboard({ onClose, setPublicServices }) {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminVerified, setAdminVerified] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [activePage, setActivePage] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dataError, setDataError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [calendarView, setCalendarView] = useState("week");
  const [calendarCursor, setCalendarCursor] = useState(localDateString());
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);
  const [selectedCustomerKey, setSelectedCustomerKey] = useState(null);
  const [savingAppointmentId, setSavingAppointmentId] = useState(null);
  const [serviceDraft, setServiceDraft] = useState(null);
  const [savingService, setSavingService] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return undefined;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAdminVerified(false);
      setCheckingAdmin(Boolean(nextSession));
      setAuthReady(true);
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setLoginError("Could not restore the administrator session. Please sign in again.");
        setSession(data?.session ?? null);
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        setLoginError("Could not restore the administrator session. Please sign in again.");
        setAuthReady(true);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !session || !supabase) {
      setAdminVerified(false);
      setCheckingAdmin(false);
      return undefined;
    }

    let active = true;
    setCheckingAdmin(true);
    supabase.rpc("is_barber_admin")
      .then(({ data, error }) => {
        if (!active) return;
        if (error || data !== true) {
          setAdminVerified(false);
          setLoginError(error
            ? "Administrator access could not be verified. Please try again or contact the site owner."
            : "This account is not authorised to access the barber dashboard.");
          setCheckingAdmin(false);
          void supabase.auth.signOut();
          return;
        }
        setLoginError("");
        setAdminVerified(true);
        setCheckingAdmin(false);
      })
      .catch(() => {
        if (!active) return;
        setAdminVerified(false);
        setLoginError("Administrator access could not be verified. Please try again or contact the site owner.");
        setCheckingAdmin(false);
        void supabase.auth.signOut();
      });

    return () => { active = false; };
  }, [authReady, session]);

  const loadData = useCallback(async (silent = false) => {
    if (!supabase) return;
    if (silent) setRefreshing(true);
    else setLoading(true);
    setDataError("");

    try {
      const [appointmentRows, serviceRows] = await Promise.all([
        fetchAllAppointments(),
        fetchServices(),
      ]);
      setAppointments(appointmentRows);
      setServices(serviceRows);
      setPublicServices?.(serviceRows.filter((service) => service.active));
      setLastUpdated(new Date());
    } catch (error) {
      const errorText = `${error?.message ?? ""} ${error?.details ?? ""}`.toLowerCase();
      setDataError(error?.code === "42703" || errorText.includes("duration_minutes")
        ? "The database is missing the duration-aware booking migration. Apply 20261205120700_duration_aware_booking.sql before using this dashboard."
        : "Dashboard records could not be loaded. Check the admin database permissions and try refreshing.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [setPublicServices]);

  const authorised = Boolean(authReady && session && adminVerified && !checkingAdmin);

  useEffect(() => {
    if (!authorised) return undefined;
    void loadData();
    const refreshTimer = window.setInterval(() => { void loadData(true); }, 30000);
    return () => window.clearInterval(refreshTimer);
  }, [authorised, loadData]);

  const serviceById = useMemo(() => new Map(services.map((service) => [service.id, service])), [services]);
  const enrichedAppointments = useMemo(() => appointments.map((appointment) => ({
    ...appointment,
    service: serviceById.get(appointment.service_id) ?? null,
  })), [appointments, serviceById]);
  const today = localDateString();
  const stats = useMemo(() => ({
    total: appointments.length,
    today: appointments.filter((item) => item.appointment_date === today).length,
    pending: appointments.filter((item) => item.status === "pending").length,
    confirmed: appointments.filter((item) => item.status === "confirmed").length,
    completed: appointments.filter((item) => item.status === "completed").length,
    cancelled: appointments.filter((item) => item.status === "cancelled").length,
  }), [appointments, today]);
  const weeklyTrend = useMemo(() => trendSeries(appointments, "week"), [appointments]);
  const monthlyTrend = useMemo(() => trendSeries(appointments, "month"), [appointments]);
  const recentAppointments = useMemo(() => [...enrichedAppointments]
    .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))
    .slice(0, 6), [enrichedAppointments]);
  const upcomingAppointments = useMemo(() => [...enrichedAppointments]
    .filter((item) => item.appointment_date >= today && ["pending", "confirmed"].includes(item.status))
    .sort((a, b) => `${a.appointment_date} ${a.appointment_time}`.localeCompare(`${b.appointment_date} ${b.appointment_time}`))
    .slice(0, 6), [enrichedAppointments, today]);
  const filteredAppointments = useMemo(() => enrichedAppointments
    .filter((item) => statusFilter === "all" || item.status === statusFilter)
    .filter((item) => !dateFilter || item.appointment_date === dateFilter)
    .filter((item) => {
      const query = search.trim().toLowerCase();
      if (!query) return true;
      return [
        item.full_name,
        item.phone,
        item.email,
        item.service?.name,
        item.status,
        item.id,
      ].some((value) => String(value ?? "").toLowerCase().includes(query));
    })
    .sort((a, b) => `${a.appointment_date} ${a.appointment_time}`.localeCompare(`${b.appointment_date} ${b.appointment_time}`)),
  [enrichedAppointments, statusFilter, dateFilter, search]);
  const customers = useMemo(() => {
    const groups = new Map();
    enrichedAppointments.forEach((appointment) => {
      const emailKey = appointment.email?.trim().toLowerCase();
      const key = emailKey || appointment.phone?.replace(/\D/g, "") || appointment.id;
      const current = groups.get(key) ?? {
        key,
        name: appointment.full_name,
        email: appointment.email,
        phone: appointment.phone,
        appointments: [],
      };
      current.appointments.push(appointment);
      groups.set(key, current);
    });
    return [...groups.values()].map((customer) => ({
      ...customer,
      appointments: customer.appointments.sort((a, b) => `${b.appointment_date} ${b.appointment_time}`.localeCompare(`${a.appointment_date} ${a.appointment_time}`)),
      upcomingCount: customer.appointments.filter((item) => item.appointment_date >= today && ["pending", "confirmed"].includes(item.status)).length,
    })).sort((a, b) => a.name.localeCompare(b.name));
  }, [enrichedAppointments, today]);
  const visibleCustomers = useMemo(() => customers.filter((customer) => {
    const query = search.trim().toLowerCase();
    return !query || [customer.name, customer.email, customer.phone]
      .some((value) => String(value ?? "").toLowerCase().includes(query));
  }), [customers, search]);
  const selectedAppointment = enrichedAppointments.find((item) => item.id === selectedAppointmentId) ?? null;
  const selectedCustomer = customers.find((customer) => customer.key === selectedCustomerKey) ?? null;

  const showNotice = (message, type = "success") => {
    setNotice({ message, type });
    window.setTimeout(() => setNotice(null), 4200);
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    if (!supabase) return;
    setLoginBusy(true);
    setLoginError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) setLoginError("Sign-in failed. Check your credentials and administrator access.");
    } catch {
      setLoginError("Could not reach Supabase. Check your connection and try again.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        showNotice("Could not sign out. Please try again.", "error");
        return;
      }
      setAdminVerified(false);
      setActivePage("overview");
      setLoginPassword("");
    } catch {
      showNotice("Could not reach Supabase to sign out. Please try again.", "error");
    }
  };

  const updateAppointmentStatus = async (appointment, status) => {
    if (!supabase || savingAppointmentId) return;
    if (["cancelled", "rejected"].includes(status)
      && !window.confirm(`Are you sure you want to ${status} this appointment?`)) return;
    setSavingAppointmentId(appointment.id);
    try {
      const { data, error } = await supabase
        .from("appointments")
        .update({ status })
        .eq("id", appointment.id)
        .select("id,status")
        .maybeSingle();
      if (error || !data) {
        showNotice(error?.code === "42501"
          ? "Update denied. Confirm this account has barber admin access and the admin grants migration is applied."
          : "Appointment update failed. Refresh and check whether its date or status changed.", "error");
      } else {
        setAppointments((items) => items.map((item) => item.id === appointment.id ? { ...item, status: data.status } : item));
        showNotice(`Appointment ${status}.`);
      }
    } catch {
      showNotice("Could not reach Supabase to update the appointment. Check your connection and try again.", "error");
    } finally {
      setSavingAppointmentId(null);
    }
  };

  const deleteAppointment = async (appointment) => {
    if (!supabase || savingAppointmentId) return;

    const confirmed = window.confirm(
      `Permanently delete the appointment for ${appointment.full_name} on ${formatDate(appointment.appointment_date)}? This cannot be undone.`
    );

    if (!confirmed) return;

    setSavingAppointmentId(appointment.id);

    try {
      const { data, error } = await supabase
        .from("appointments")
        .delete()
        .eq("id", appointment.id)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        showNotice(
          error?.code === "42501"
            ? "Delete denied. Confirm this account has barber admin access and the admin delete migration is applied."
            : "Appointment deletion failed. Refresh and try again.",
          "error"
        );
      } else {
        setAppointments((items) => items.filter((item) => item.id !== appointment.id));
        setSelectedAppointmentId((current) => current === appointment.id ? null : current);
        showNotice("Appointment permanently deleted.");
      }
    } catch {
      showNotice("Could not reach Supabase to delete the appointment. Check your connection and try again.", "error");
    } finally {
      setSavingAppointmentId(null);
    }
  };
  const saveAppointmentSchedule = async (appointment, date, time) => {
    if (!supabase || savingAppointmentId) return false;
    setSavingAppointmentId(appointment.id);
    try {
      const { data, error } = await supabase
        .from("appointments")
        .update({ appointment_date: date, appointment_time: time })
        .eq("id", appointment.id)
        .select("id,appointment_date,appointment_time")
        .maybeSingle();
      if (error || !data) {
        showNotice("Reschedule failed. Check the date, opening hours and existing bookings.", "error");
        return false;
      }
      setAppointments((items) => items.map((item) => item.id === appointment.id
        ? { ...item, appointment_date: data.appointment_date, appointment_time: data.appointment_time }
        : item));
      showNotice("Appointment rescheduled.");
      return true;
    } catch {
      showNotice("Could not reach Supabase to reschedule. Check your connection and try again.", "error");
      return false;
    } finally {
      setSavingAppointmentId(null);
    }
  };

  const toggleService = async (service) => {
    if (!supabase || savingService) return;
    setSavingService(true);
    try {
      const { data, error } = await supabase
        .from("services")
        .update({ active: !service.active })
        .eq("id", service.id)
        .select(serviceSelect)
        .single();
      if (error) {
        showNotice("Service status could not be updated. Check admin permissions.", "error");
      } else {
        const next = services.map((item) => item.id === service.id ? data : item);
        setServices(next);
        setPublicServices?.(next.filter((item) => item.active));
        showNotice(`${data.name} ${data.active ? "activated" : "deactivated"}.`);
      }
    } catch {
      showNotice("Could not reach Supabase to update this service. Check your connection and try again.", "error");
    } finally {
      setSavingService(false);
    }
  };

  const saveService = async (event) => {
    event.preventDefault();
    if (!supabase || !serviceDraft || savingService) return;
    const name = serviceDraft.name.trim();
    const price = Number(serviceDraft.price);
    const duration = Number(serviceDraft.duration);
    if (!name || name.length > 120 || !Number.isFinite(price) || price < 0
      || !Number.isInteger(duration) || duration < 10 || duration > 240) {
      showNotice("Enter a service name, non-negative price and duration from 10 to 240 minutes.", "error");
      return;
    }
    setSavingService(true);
    const payload = {
      name,
      description: serviceDraft.description.trim(),
      price,
      duration,
      active: Boolean(serviceDraft.active),
      sort_order: Number.isInteger(Number(serviceDraft.sort_order))
        ? Number(serviceDraft.sort_order)
        : services.length + 1,
      image: serviceDraft.image || "",
    };
    try {
      const query = serviceDraft.id
        ? supabase.from("services").update(payload).eq("id", serviceDraft.id)
        : supabase.from("services").insert(payload);
      const { data, error } = await query.select(serviceSelect).single();
      if (error) {
        showNotice(error.code === "23505"
          ? "A service with that name already exists."
          : "Service could not be saved. Check admin permissions and try again.", "error");
      } else {
        const next = serviceDraft.id
          ? services.map((item) => item.id === data.id ? data : item)
          : [...services, data];
        next.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
        setServices(next);
        setPublicServices?.(next.filter((item) => item.active));
        setServiceDraft(null);
        showNotice(`${data.name} saved.`);
      }
    } catch {
      showNotice("Could not reach Supabase to save this service. Check your connection and try again.", "error");
    } finally {
      setSavingService(false);
    }
  };

  const goToPage = (page) => {
    setActivePage(page);
    setMobileNavOpen(false);
  };

  if (!supabase) {
    return <div className="ba-auth-page">
      <div className="ba-auth-card">
        <BrandMark />
        <span className="ba-eyebrow">ADMIN ACCESS</span>
        <h1>Dashboard setup needed.</h1>
        <p>Connect the development Supabase project to sign in and manage bookings.</p>
        <button className="ba-button ba-button--secondary" onClick={onClose}>Return to the studio</button>
      </div>
    </div>;
  }

  if (!authReady || checkingAdmin) {
    return <div className="ba-auth-page"><div className="ba-auth-card ba-auth-card--loading"><span className="ba-spinner" /><p>Verifying secure barber accessâ€¦</p></div></div>;
  }

  if (!session || !adminVerified) {
    return <div className="ba-auth-page">
      <button className="ba-back-link" onClick={onClose}><ChevronLeft size={17} /> Back to The Cartel Barber</button>
      <form className="ba-auth-card" onSubmit={handleLogin}>
        <BrandMark />
        <span className="ba-eyebrow">THE CARTEL BARBER STUDIO</span>
        <h1>Welcome back.</h1>
        <p>Sign in with your authorised salon administrator account.</p>
        <label>Email address<input type="email" autoComplete="username" required value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} /></label>
        {loginError && <p className="ba-form-error" role="alert">{loginError}</p>}
        <button className="ba-button" type="submit" disabled={loginBusy}>{loginBusy ? "Checking accessâ€¦" : "Sign in securely"}<ArrowUpRight size={16} /></button>
        <div className="ba-auth-foot"><ShieldCheck size={15} /> Access is verified by Supabase Auth and database RLS.</div>
      </form>
    </div>;
  }

  const currentPage = pageItems.find((item) => item.id === activePage) ?? pageItems[0];
  const trendValue = (series) => series.reduce((sum, item) => sum + item.value, 0);

  return <div className="barber-admin">
    <button className={`ba-mobile-scrim ${mobileNavOpen ? "is-visible" : ""}`} onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />
    <aside className={`ba-sidebar ${mobileNavOpen ? "is-open" : ""}`}>
      <div className="ba-brand"><BrandMark compact /><span>THE CARTEL<small>BARBER STUDIO</small></span></div>
      <div className="ba-side-label">WORKSPACE</div>
      <nav className="ba-nav" aria-label="Administrator navigation">
        {pageItems.map(({ id, label, icon: Icon }) => <button
          type="button"
          className={activePage === id ? "is-active" : ""}
          key={id}
          onClick={() => goToPage(id)}
          aria-current={activePage === id ? "page" : undefined}
        ><Icon size={18} /><span>{label}</span>{id === "appointments" && stats.pending > 0 && <b>{stats.pending}</b>}</button>)}
      </nav>
      <div className="ba-sidebar-bottom">
        <div className="ba-user-chip"><span>{session.user.email?.slice(0, 1).toUpperCase() || "K"}</span><div><b>Barber admin</b><small>{session.user.email}</small></div></div>
        <button className="ba-logout" onClick={handleLogout}><LogOut size={17} /> Log out</button>
        <button className="ba-site-link" onClick={onClose}>View customer website <ArrowUpRight size={14} /></button>
      </div>
    </aside>

    <div className="ba-main">
      <header className="ba-topbar">
        <button className="ba-mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={21} /></button>
        <div className="ba-breadcrumb"><span>THE CARTEL</span><i>/</i><b>{currentPage.label}</b></div>
        <label className="ba-global-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search bookings or customers" aria-label="Search bookings or customers" /></label>
        <button className="ba-refresh" onClick={() => loadData(true)} disabled={refreshing} aria-label="Refresh dashboard data"><RefreshCw size={17} className={refreshing ? "is-spinning" : ""} /></button>
        <div className="ba-top-user"><span>{session.user.email?.slice(0, 1).toUpperCase() || "K"}</span><small>{session.user.email}</small></div>
      </header>

      <main className="ba-content">
        <div className="ba-page-heading">
          <div><span className="ba-eyebrow">YOUR STUDIO Â· {formatDate(today, { day: "numeric", month: "long", year: "numeric" })}</span><h1>{activePage === "overview" ? "Studio overview" : currentPage.label}</h1><p>Appointment management for The Cartel Barber.</p></div>
          <div className="ba-heading-actions">
            {lastUpdated && <span className="ba-last-updated">Updated {new Intl.DateTimeFormat("en-ZA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" }).format(lastUpdated)}</span>}
            {activePage === "appointments" && <button className="ba-button ba-button--small" onClick={() => { setServiceDraft(null); goToPage("appointments"); }}><CalendarDays size={15} /> Manage bookings</button>}
          </div>
        </div>

        {dataError && <div className="ba-alert ba-alert--error" role="alert"><span>{dataError}</span><button onClick={() => loadData()}><RefreshCw size={15} /> Retry</button></div>}
        {notice && <div className={`ba-toast ba-toast--${notice.type}`} role="status">{notice.type === "success" ? <Check size={16} /> : <X size={16} />}{notice.message}<button onClick={() => setNotice(null)} aria-label="Dismiss message"><X size={15} /></button></div>}

        {loading && appointments.length === 0 && <div className="ba-loading-state"><span className="ba-spinner" />Loading live Supabase recordsâ€¦</div>}

        {activePage === "overview" && <section className="ba-page-section">
          <div className="ba-stat-grid">
            <StatCard label="Total appointments" value={stats.total} icon={CalendarDays} tone="dark" />
            <StatCard label="Scheduled today" value={stats.today} icon={Clock3} tone="gold" />
            <StatCard label="Pending" value={stats.pending} icon={Clock3} tone="cream" />
            <StatCard label="Confirmed" value={stats.confirmed} icon={Check} tone="green" />
            <StatCard label="Completed" value={stats.completed} icon={Check} tone="dark" />
            <StatCard label="Cancelled" value={stats.cancelled} icon={X} tone="rose" />
          </div>
          <div className="ba-overview-grid">
            <TrendChart data={weeklyTrend} title="Booking activity" caption={`${trendValue(weeklyTrend)} appointments created in the last 7 days`} />
            <section className="ba-panel ba-period-panel">
              <div className="ba-panel-heading"><div><h2>Booking pulse</h2><p>Live totals from appointment records</p></div><BarChart3 size={19} /></div>
              <div className="ba-period-stat"><span>THIS MONTH</span><strong>{trendValue(monthlyTrend.slice(-1))}</strong><small>appointments created this month</small></div>
              <div className="ba-period-stat"><span>ACTIVE SERVICES</span><strong>{services.filter((service) => service.active).length}</strong><small>available on the customer menu</small></div>
              <div className="ba-period-foot"><span>Auto-refreshes every 30 seconds</span><i /></div>
            </section>
          </div>
          <div className="ba-overview-grid ba-overview-grid--lower">
            <section className="ba-panel">
              <div className="ba-panel-heading"><div><h2>Upcoming appointments</h2><p>Next scheduled clients</p></div><button className="ba-text-button" onClick={() => goToPage("appointments")}>View all <ArrowUpRight size={14} /></button></div>
              {upcomingAppointments.length === 0 ? <EmptyState title="Nothing on the schedule" copy="New customer bookings will appear here automatically." /> : <div className="ba-compact-list">
                {upcomingAppointments.map((item) => <AppointmentCompact key={item.id} appointment={item} onClick={() => setSelectedAppointmentId(item.id)} />)}
              </div>}
            </section>
            <section className="ba-panel">
              <div className="ba-panel-heading"><div><h2>Recent activity</h2><p>Latest booking updates</p></div><Clock3 size={18} /></div>
              {recentAppointments.length === 0 ? <EmptyState title="No activity yet" copy="Appointment activity will appear as customers book." /> : <div className="ba-activity-list">
                {recentAppointments.map((item) => <div className="ba-activity-item" key={item.id}><i className={`ba-activity-dot ba-activity-dot--${item.status}`} /><div><b>{item.full_name}</b><span>{item.service?.name || "Barber service"} Â· {item.status}</span></div><small>{formatDate(item.appointment_date, { day: "numeric", month: "short" })}</small></div>)}
              </div>}
            </section>
          </div>
        </section>}

        {activePage === "appointments" && <section className="ba-page-section">
          <div className="ba-filter-bar">
            <label><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, phone, email or service" /></label>
            <label className="ba-filter-select"><span>Status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{appointmentStatuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label>
            <label className="ba-filter-select"><span>Date</span><input type="date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} /></label>
            {(search || statusFilter !== "all" || dateFilter) && <button className="ba-clear-filters" onClick={() => { setSearch(""); setStatusFilter("all"); setDateFilter(""); }}>Clear filters</button>}
          </div>
          <div className="ba-results-meta"><span>{filteredAppointments.length} appointment{filteredAppointments.length === 1 ? "" : "s"}</span><span>{loading ? "Updatingâ€¦" : "Live records"}</span></div>
          {filteredAppointments.length === 0 ? <EmptyState title={appointments.length ? "No matching appointments" : "No appointments yet"} copy={appointments.length ? "Try changing the search or filters." : "New customer bookings will appear here automatically."} />
            : <div className="ba-table-wrap"><table className="ba-appointments-table">
              <thead><tr><th>Appointment</th><th>Customer</th><th>Service</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{filteredAppointments.map((item) => <tr key={item.id}>
                <td data-label="Date & time"><b>{formatDate(item.appointment_date, { day: "numeric", month: "short", year: "numeric" })}</b><span>{formatTime(item.appointment_time)}{appointmentEnd(item, item.service) ? `â€“${appointmentEnd(item, item.service)}` : ""}</span></td>
                <td data-label="Customer"><b>{item.full_name}</b><span>{item.phone} Â· {item.email}</span></td>
                <td data-label="Service"><b>{item.service?.name || "Service"}</b><span>{formatMoney(item.service?.price)}{item.duration_minutes ? ` Â· ${item.duration_minutes} min` : ""}</span></td>
                <td data-label="Status"><StatusBadge status={item.status} /></td>
                <td data-label="Actions"><div className="ba-row-actions"><button title="View details" onClick={() => setSelectedAppointmentId(item.id)}>Details</button><button title="Permanently delete appointment" disabled={savingAppointmentId === item.id} onClick={() => deleteAppointment(item)}>Delete</button>{item.status === "pending" && <button title="Confirm" disabled={savingAppointmentId === item.id} onClick={() => updateAppointmentStatus(item, "confirmed")}>Confirm</button>}{item.status === "pending" && <button title="Reject" disabled={savingAppointmentId === item.id} onClick={() => updateAppointmentStatus(item, "rejected")}>Reject</button>}{item.status === "confirmed" && <button title="Mark completed" disabled={savingAppointmentId === item.id} onClick={() => updateAppointmentStatus(item, "completed")}>Complete</button>}{["pending", "confirmed"].includes(item.status) && <button title="Cancel" disabled={savingAppointmentId === item.id} onClick={() => updateAppointmentStatus(item, "cancelled")}>Cancel</button>}</div></td>
              </tr>)}</tbody>
            </table></div>}
        </section>}

        {activePage === "calendar" && <section className="ba-page-section">
          <div className="ba-calendar-toolbar">
            <div className="ba-calendar-nav"><button onClick={() => setCalendarCursor((value) => changeCalendarCursor(value, calendarView, -1))} aria-label="Previous period"><ChevronLeft size={18} /></button><button onClick={() => setCalendarCursor(today)} className="ba-today-button">Today</button><button onClick={() => setCalendarCursor((value) => changeCalendarCursor(value, calendarView, 1))} aria-label="Next period"><ChevronRight size={18} /></button><h2>{calendarView === "day" ? formatDate(calendarCursor) : calendarView === "month" ? formatDate(calendarCursor, { month: "long", year: "numeric" }) : `${formatDate(startOfWeek(calendarCursor), { day: "numeric", month: "short" })} â€“ ${formatDate(addDays(startOfWeek(calendarCursor), 6), { day: "numeric", month: "short", year: "numeric" })}`}</h2></div>
            <div className="ba-view-switch">{["day", "week", "month"].map((view) => <button key={view} className={calendarView === view ? "is-active" : ""} onClick={() => setCalendarView(view)}>{view}</button>)}</div>
          </div>
          <CalendarGrid
            appointments={enrichedAppointments}
            dates={calendarDates(calendarCursor, calendarView)}
            view={calendarView}
            cursor={calendarCursor}
            onSelect={(item) => setSelectedAppointmentId(item.id)}
          />
        </section>}

        {activePage === "customers" && <section className="ba-page-section">
          <div className="ba-filter-bar ba-filter-bar--single"><label><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customers by name, phone or email" /></label></div>
          {visibleCustomers.length === 0 ? <EmptyState title={customers.length ? "No matching customers" : "No customer records yet"} copy="Customer profiles are grouped from existing appointments." />
            : <div className="ba-table-wrap"><table className="ba-appointments-table ba-customers-table"><thead><tr><th>Customer</th><th>Contact</th><th>Appointments</th><th>Upcoming</th><th>History</th></tr></thead><tbody>
              {visibleCustomers.map((customer) => <tr key={customer.key}><td data-label="Customer"><b>{customer.name}</b></td><td data-label="Contact"><span><Phone size={13} /> {customer.phone}</span><span><Mail size={13} /> {customer.email}</span></td><td data-label="Appointments"><b>{customer.appointments.length}</b></td><td data-label="Upcoming">{customer.upcomingCount}</td><td data-label="History"><button className="ba-inline-link" onClick={() => setSelectedCustomerKey(customer.key)}>View history <ArrowUpRight size={14} /></button></td></tr>)}
            </tbody></table></div>}
        </section>}

        {activePage === "services" && <section className="ba-page-section">
          <div className="ba-services-heading"><div><p>Manage the existing customer menu. Deactivating a service keeps its history intact.</p></div><button className="ba-button" onClick={() => setServiceDraft({ name: "", description: "", price: "", duration: "", active: true, image: "", sort_order: services.length + 1 })}><Plus size={16} /> Add service</button></div>
          {serviceDraft && <form className="ba-service-form ba-panel" onSubmit={saveService}>
            <div className="ba-panel-heading"><div><h2>{serviceDraft.id ? "Edit service" : "Add a service"}</h2><p>All fields save directly to the existing Supabase services table.</p></div><button type="button" className="ba-icon-button" onClick={() => setServiceDraft(null)} aria-label="Close service form"><X size={18} /></button></div>
            <div className="ba-service-form-grid">
              <label>Service name<input required maxLength={120} value={serviceDraft.name} onChange={(event) => setServiceDraft((item) => ({ ...item, name: event.target.value }))} /></label>
              <label>Price (R)<input required type="number" min="0" step="0.01" value={serviceDraft.price} onChange={(event) => setServiceDraft((item) => ({ ...item, price: event.target.value }))} /></label>
              <label>Duration (minutes)<input required type="number" min="10" max="240" step="1" value={serviceDraft.duration} onChange={(event) => setServiceDraft((item) => ({ ...item, duration: event.target.value }))} /></label>
              <label className="ba-service-active"><input type="checkbox" checked={Boolean(serviceDraft.active)} onChange={(event) => setServiceDraft((item) => ({ ...item, active: event.target.checked }))} /> Active on the booking menu</label>
              <label className="ba-service-description">Description<textarea rows="3" maxLength="500" value={serviceDraft.description} onChange={(event) => setServiceDraft((item) => ({ ...item, description: event.target.value }))} /></label>
            </div>
            <div className="ba-form-actions"><button type="button" className="ba-button ba-button--secondary" onClick={() => setServiceDraft(null)}>Discard</button><button type="submit" className="ba-button" disabled={savingService}>{savingService ? "Savingâ€¦" : "Save service"}</button></div>
          </form>}
          {services.length === 0 ? <EmptyState title="No services loaded" copy="Refresh the dashboard or check administrator permissions." />
            : <div className="ba-service-grid">{services.map((service) => <article className={`ba-service-card ${!service.active ? "is-inactive" : ""}`} key={service.id}>
              <div className="ba-service-card-top"><span className="ba-service-icon"><Scissors size={18} /></span><StatusBadge status={service.active ? "active" : "inactive"} /></div>
              <h2>{service.name}</h2><p>{service.description || "No description added."}</p>
              <div className="ba-service-meta"><strong>{formatMoney(service.price)}</strong><span>{service.duration ? `${service.duration} min` : "Duration required"}</span></div>
              <div className="ba-service-actions"><button onClick={() => setServiceDraft({ ...service, price: String(service.price), duration: String(service.duration ?? "") })}>Edit details</button><button disabled={savingService} onClick={() => toggleService(service)}>{service.active ? "Deactivate" : "Activate"}</button></div>
            </article>)}</div>}
        </section>}

        {activePage === "reports" && <section className="ba-page-section">
          <div className="ba-report-summary">
            <div><span>Total bookings</span><strong>{stats.total}</strong></div>
            <div><span>Completed</span><strong>{stats.completed}</strong></div>
            <div><span>Cancelled</span><strong>{stats.cancelled}</strong></div>
            <div><span>Pending approval</span><strong>{stats.pending}</strong></div>
          </div>
          <div className="ba-overview-grid">
            <TrendChart data={weeklyTrend} title="Daily booking trend" caption="Bookings created in the last 7 days" />
            <TrendChart data={monthlyTrend} title="Monthly booking trend" caption="Bookings created over the last 6 months" />
          </div>
          <section className="ba-panel ba-popular-services">
            <div className="ba-panel-heading"><div><h2>Popular services</h2><p>Ranked by appointments in the live database</p></div><Scissors size={18} /></div>
            {services.length === 0 ? <EmptyState title="No service data" copy="Service popularity will appear when booking records exist." />
              : [...services].map((service) => ({
                ...service,
                bookingCount: appointments.filter((item) => item.service_id === service.id).length,
              })).sort((a, b) => b.bookingCount - a.bookingCount).slice(0, 6).map((service) => {
                const max = Math.max(1, appointments.length);
                return <div className="ba-popular-row" key={service.id}><span>{service.name}</span><div><i style={{ width: `${(service.bookingCount / max) * 100}%` }} /></div><b>{service.bookingCount}</b></div>;
              })}
          </section>
        </section>}

        {activePage === "settings" && <section className="ba-page-section ba-settings-grid">
          <article className="ba-panel">
            <div className="ba-panel-heading"><div><h2>Administrator account</h2><p>Signed in through Supabase Auth</p></div><ShieldCheck size={19} /></div>
            <div className="ba-setting-row"><span>Account email</span><b>{session.user.email}</b></div>
            <div className="ba-setting-row"><span>Admin access</span><b className="ba-verified"><Check size={15} /> Verified by database policy</b></div>
            <button className="ba-button ba-button--secondary" onClick={handleLogout}><LogOut size={15} /> Sign out</button>
          </article>
          <article className="ba-panel">
            <div className="ba-panel-heading"><div><h2>Data protection</h2><p>Customer information access</p></div><ShieldCheck size={19} /></div>
            <p className="ba-settings-copy">Appointment and service access is guarded by Supabase Row Level Security. The dashboard verifies the administrator allowlist before requesting customer records; database policies remain the enforcement layer.</p>
            <div className="ba-setting-row"><span>Appointments loaded</span><b>{appointments.length}</b></div>
            <div className="ba-setting-row"><span>Last refresh</span><b>{lastUpdated ? new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Johannesburg" }).format(lastUpdated) : "Not yet loaded"}</b></div>
          </article>
        </section>}

        {dataError && <div className="ba-footer-note"><ShieldCheck size={14} /> Data access is protected by administrator-only database policies.</div>}
      </main>
    </div>

    {selectedAppointment && <AppointmentDetails
      appointment={selectedAppointment}
      saving={savingAppointmentId === selectedAppointment.id}
      onClose={() => setSelectedAppointmentId(null)}
      onStatus={(status) => updateAppointmentStatus(selectedAppointment, status)}
      onReschedule={(date, time) => saveAppointmentSchedule(selectedAppointment, date, time)}
    />}
    {selectedCustomer && <CustomerHistory customer={selectedCustomer} onClose={() => setSelectedCustomerKey(null)} />}
  </div>;
}

function BrandMark({ compact = false }) {
  return <span className={`ba-mark ${compact ? "ba-mark--compact" : ""}`} aria-hidden="true"><Scissors size={compact ? 17 : 22} /></span>;
}

function AppointmentCompact({ appointment, onClick }) {
  return <button className="ba-compact-appointment" onClick={onClick}>
    <span className="ba-compact-date"><b>{formatDate(appointment.appointment_date, { day: "numeric" })}</b><small>{formatDate(appointment.appointment_date, { month: "short" })}</small></span>
    <span className="ba-compact-info"><b>{appointment.full_name}</b><small>{appointment.service?.name || "Barber service"} Â· {formatTime(appointment.appointment_time)}</small></span>
    <StatusBadge status={appointment.status} />
  </button>;
}

function CalendarGrid({ appointments, dates, view, cursor, onSelect }) {
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const monthKey = cursor.slice(0, 7);
  const byDate = useMemo(() => {
    const grouped = new Map();
    appointments.forEach((item) => {
      const group = grouped.get(item.appointment_date) ?? [];
      group.push(item);
      grouped.set(item.appointment_date, group);
    });
    return grouped;
  }, [appointments]);

  if (view === "day") {
    const dayItems = [...(byDate.get(cursor) ?? [])].sort((a, b) => a.appointment_time.localeCompare(b.appointment_time));
    const hours = Array.from({ length: 9 }, (_, index) => `${String(index + 9).padStart(2, "0")}:00`);
    return <div className="ba-day-calendar">{hours.map((hour) => {
      const items = dayItems.filter((item) => formatTime(item.appointment_time) === hour);
      return <div className="ba-day-hour" key={hour}><span>{hour}</span><div>{items.length ? items.map((item) => <CalendarAppointment key={item.id} appointment={item} onSelect={onSelect} />) : <i className="ba-hour-empty" />}</div></div>;
    })}</div>;
  }

  if (view === "week") {
    return <div className="ba-week-calendar">{dates.map((date) => {
      const items = [...(byDate.get(date) ?? [])].sort((a, b) => a.appointment_time.localeCompare(b.appointment_time));
      return <section className="ba-week-day" key={date}>
        <header><span>{weekdays[(parseDate(date).getUTCDay() + 6) % 7]}</span><b>{formatDate(date, { day: "numeric", month: "short" })}</b></header>
        <div>{items.length ? items.map((item) => <CalendarAppointment key={item.id} appointment={item} onSelect={onSelect} compact />) : <small>No bookings</small>}</div>
      </section>;
    })}</div>;
  }

  return <div className="ba-month-calendar">
    {weekdays.map((day) => <div className="ba-month-weekday" key={day}>{day}</div>)}
    {dates.map((date) => {
      const items = [...(byDate.get(date) ?? [])].sort((a, b) => a.appointment_time.localeCompare(b.appointment_time));
      return <section className={`ba-month-day ${date.slice(0, 7) !== monthKey ? "is-outside" : ""}`} key={date}>
        <b>{parseDate(date).getUTCDate()}</b>
        <div>{items.map((item) => <CalendarAppointment key={item.id} appointment={item} onSelect={onSelect} compact />)}</div>
      </section>;
    })}
  </div>;
}

function CalendarAppointment({ appointment, onSelect, compact = false }) {
  return <button className={`ba-calendar-event ba-calendar-event--${appointment.status} ${compact ? "is-compact" : ""}`} onClick={() => onSelect(appointment)} title={`${formatTime(appointment.appointment_time)} Â· ${appointment.full_name}`}>
    <b>{formatTime(appointment.appointment_time)}</b><span>{appointment.full_name}</span>{!compact && <small>{appointment.service?.name || "Barber service"}</small>}
  </button>;
}

function AppointmentDetails({ appointment, saving, onClose, onStatus, onReschedule }) {
  const [date, setDate] = useState(appointment.appointment_date);
  const [time, setTime] = useState(formatTime(appointment.appointment_time));
  const [rescheduling, setRescheduling] = useState(false);
  const saveSchedule = async (event) => {
    event.preventDefault();
    setRescheduling(true);
    const saved = await onReschedule(date, time);
    setRescheduling(false);
    if (saved) onClose();
  };
  const serviceDuration = appointment.duration_minutes ?? appointment.service?.duration;

  return <div className="ba-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ba-detail-modal" role="dialog" aria-modal="true" aria-labelledby="ba-detail-title">
      <button className="ba-modal-close" onClick={onClose} aria-label="Close appointment details"><X size={19} /></button>
      <span className="ba-eyebrow">APPOINTMENT DETAILS</span>
      <div className="ba-detail-title-row"><h2 id="ba-detail-title">{appointment.full_name}</h2><StatusBadge status={appointment.status} /></div>
      <div className="ba-detail-service"><Scissors size={17} /><span><b>{appointment.service?.name || "Barber service"}</b><small>{formatMoney(appointment.service?.price)}{serviceDuration ? ` Â· ${serviceDuration} minutes` : ""}</small></span></div>
      <div className="ba-detail-grid">
        <div><small>DATE & TIME</small><b>{formatDate(appointment.appointment_date)} Â· {formatTime(appointment.appointment_time)}{appointmentEnd(appointment, appointment.service) ? `â€“${appointmentEnd(appointment, appointment.service)}` : ""}</b></div>
        <div><small>PHONE</small><a href={`tel:${appointment.phone}`}><Phone size={14} />{appointment.phone}</a></div>
        <div><small>EMAIL</small><a href={`mailto:${appointment.email}`}><Mail size={14} />{appointment.email}</a></div>
        <div><small>BOOKING ID</small><b className="ba-mono-id">{appointment.id}</b></div>
      </div>
      {appointment.notes && <div className="ba-detail-notes"><small>CUSTOMER NOTES</small><p>{appointment.notes}</p></div>}
      {["pending", "confirmed"].includes(appointment.status) && <form className="ba-reschedule-form" onSubmit={saveSchedule}>
        <strong>Reschedule</strong>
        <div><label>Date<input type="date" required min={localDateString()} value={date} onChange={(event) => setDate(event.target.value)} /></label><label>Time<input type="time" required step="3600" min="09:00" max="17:00" value={time} onChange={(event) => setTime(event.target.value)} /></label></div>
        <button type="submit" className="ba-button ba-button--secondary" disabled={saving || rescheduling}>{rescheduling ? "Savingâ€¦" : "Save schedule"}</button>
      </form>}
      <div className="ba-detail-actions">
        {appointment.status === "pending" && <><button className="ba-button" disabled={saving} onClick={() => onStatus("confirmed")}><Check size={15} /> Confirm</button><button className="ba-button ba-button--secondary" disabled={saving} onClick={() => onStatus("rejected")}>Reject</button></>}
        {appointment.status === "confirmed" && <button className="ba-button" disabled={saving} onClick={() => onStatus("completed")}><Check size={15} /> Mark completed</button>}
        {["pending", "confirmed"].includes(appointment.status) && <button className="ba-button ba-button--danger" disabled={saving} onClick={() => onStatus("cancelled")}>Cancel appointment</button>}
      </div>
    </section>
  </div>;
}

function CustomerHistory({ customer, onClose }) {
  return <div className="ba-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ba-detail-modal ba-customer-modal" role="dialog" aria-modal="true" aria-labelledby="ba-customer-title">
      <button className="ba-modal-close" onClick={onClose} aria-label="Close customer history"><X size={19} /></button>
      <span className="ba-eyebrow">CUSTOMER PROFILE</span>
      <h2 id="ba-customer-title">{customer.name}</h2>
      <div className="ba-customer-contact"><a href={`tel:${customer.phone}`}><Phone size={15} />{customer.phone}</a><a href={`mailto:${customer.email}`}><Mail size={15} />{customer.email}</a></div>
      <div className="ba-customer-counts"><div><b>{customer.appointments.length}</b><span>Total appointments</span></div><div><b>{customer.upcomingCount}</b><span>Upcoming</span></div></div>
      <h3>Appointment history</h3>
      <div className="ba-customer-history">{customer.appointments.length ? customer.appointments.map((item) => <div key={item.id}><span><b>{formatDate(item.appointment_date)}</b><small>{formatTime(item.appointment_time)} Â· {item.service?.name || "Barber service"}</small></span><StatusBadge status={item.status} /></div>) : <p>No appointments recorded.</p>}</div>
    </section>
  </div>;
}
