import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown,
  Clock3, MapPin, Menu, MessageCircle, Scissors, ShieldCheck,
  Sparkles, Star, X,
} from "lucide-react";
import { isDevelopmentSupabaseProject, supabase } from "./supabase.js";
const newFadeBack = "/assets/fade-back.jpeg";
const newFadeSide = "/assets/fade-side.jpeg";
const newFadeAngle = "/assets/fade-angle.jpeg";

const AdminDashboard = lazy(() => import("./admin/AdminDashboard.jsx"));

const asset = (file) => `/assets/${file}`;
const requiresTurnstile = !isDevelopmentSupabaseProject;
const developmentTurnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY_DEV
  || import.meta.env.VITE_TURNSTILE_SITE_KEY
  || "1x00000000000000000000AA";
const turnstileSiteKey = requiresTurnstile
  ? import.meta.env.DEV
    ? developmentTurnstileSiteKey
    : import.meta.env.VITE_TURNSTILE_SITE_KEY_PROD || import.meta.env.VITE_TURNSTILE_SITE_KEY
  : "";
let turnstileApiPromise;

async function readFunctionError(error) {
  const response = error?.context;
  if (!response || typeof response.clone !== "function") return null;
  try {
    const responseBody = await response.clone().json();
    return typeof responseBody?.error === "string" && responseBody.error.trim()
      ? responseBody.error
      : null;
  } catch {
    return null;
  }
}

function loadTurnstileApi() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileApiPromise) return turnstileApiPromise;

  turnstileApiPromise = new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-turnstile-api="true"]');
    if (script?.dataset.loaded === "true") {
      script.remove();
      script = null;
    }
    if (!script) {
      script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.turnstileApi = "true";
    }

    let timeoutId;
    const cleanup = () => {
      window.clearTimeout(timeoutId);
      script.removeEventListener("load", handleLoad);
      script.removeEventListener("error", handleError);
    };
    const handleLoad = () => {
      cleanup();
      if (window.turnstile) {
        script.dataset.loaded = "true";
        resolve(window.turnstile);
      } else {
        script.remove();
        reject(new Error("Turnstile API did not initialize."));
      }
    };
    const handleError = () => {
      cleanup();
      script.remove();
      reject(new Error("Turnstile API failed to load."));
    };

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    timeoutId = window.setTimeout(handleError, 20000);
    if (!script.isConnected) document.head.appendChild(script);
  }).catch((error) => {
    turnstileApiPromise = null;
    throw error;
  });

  return turnstileApiPromise;
}

const photos = [
  { file: "WhatsApp Image 2026-12-05 at 11.32.30.jpeg", title: "Clean low fade", tag: "THE DETAIL" },
  { file: "WhatsApp Image 2026-12-05 at 11.32.30 (1).jpeg", title: "Classic fade", tag: "THE FINISH" },
  { file: "WhatsApp Image 2026-12-05 at 11.32.31.jpeg", title: "Texture, shaped", tag: "THE CRAFT" },
  { file: "WhatsApp Image 2026-12-05 at 11.32.31 (1).jpeg", title: "Studio session", tag: "IN THE CHAIR" },
  { file: "WhatsApp Image 2026-12-05 at 11.39.21.jpeg", title: "A sharper silhouette", tag: "THE CARTEL CUT" },
  { file: "WhatsApp Image 2026-12-05 at 11.39.21 (1).jpeg", title: "Shape-up, perfected", tag: "THE LINE-UP" },
  { src: newFadeBack, title: "Clean high fade", tag: "THE FINISH" },
  { src: newFadeSide, title: "Sharp profile fade", tag: "THE DETAIL" },
  { src: newFadeAngle, title: "Classic cut, clean lines", tag: "THE CRAFT" },
];

const initialServices = [
  { id: "plain-cut-bald", name: "Plain Cut - Bald", description: "", price: 25, duration: null, image: photos[0].file },
  { id: "plain-cut-brush", name: "Plain Cut - Brush", description: "", price: 35, duration: null, image: photos[2].file },
  { id: "plain-cut-brush-cut", name: "Plain Cut - Brush Cut", description: "", price: 50, duration: null, image: photos[1].file },
  { id: "plain-cut-classic-cut", name: "Plain Cut - Classic Cut", description: "", price: 70, duration: null, image: photos[3].file },
  { id: "enhancements-brush", name: "Cut & Enhancements - Brush", description: "", price: 45, duration: null, image: photos[2].file },
  { id: "enhancements-brush-cut", name: "Cut & Enhancements - Brush Cut", description: "", price: 60, duration: null, image: photos[4].file },
  { id: "enhancements-classic-cut", name: "Cut & Enhancements - Classic Cut", description: "", price: 80, duration: null, image: photos[5].file },
  { id: "dye-set-brush", name: "Cut & Dye Set - Brush", description: "", price: 60, duration: null, image: photos[3].file },
  { id: "dye-set-brush-cut", name: "Cut & Dye Set - Brush Cut", description: "", price: 80, duration: null, image: photos[1].file },
  { id: "dye-set-classic-cut", name: "Cut & Dye Set - Classic Cut", description: "", price: 100, duration: null, image: photos[5].file },
  { id: "colors-plain-color", name: "Colors & Designs - Plain Color", description: "", price: 150, duration: null, image: photos[4].file },
  { id: "colors-bleach", name: "Colors & Designs - Bleach", description: "", price: 250, duration: null, image: photos[3].file },
  { id: "colors-bleach-color", name: "Colors & Designs - Bleach & Color", description: "", price: 350, duration: null, image: photos[5].file },
  { id: "colors-line-design-trim", name: "Colors & Designs - Line Design or Trim", description: "", price: 15, duration: null, image: photos[5].file },
  { id: "colors-graphic-design", name: "Colors & Designs - Graphic Design", description: "", price: 25, duration: null, image: photos[2].file },
];

const priceCategories = [
  { title: "PLAIN CUT", prefix: "Plain Cut -" },
  { title: "CUT & ENHANCEMENTS", prefix: "Cut & Enhancements -" },
  { title: "CUT & DYE SET", prefix: "Cut & Dye Set -" },
  { title: "COLOURS & DESIGNS", prefix: "Colors & Designs -" },
];

function groupServicesByCategory(services) {
  const categories = priceCategories.map((category) => ({
    ...category,
    services: services.filter((service) => service.name.startsWith(category.prefix)),
  }));
  const otherServices = services.filter((service) => !priceCategories.some((category) => service.name.startsWith(category.prefix)));
  if (otherServices.length) categories.push({ title: "OTHER SERVICES", prefix: "", services: otherServices });
  return categories.filter((category) => category.services.length);
}

function isMonday(date) {
  return new Date(`${date}T12:00:00Z`).getUTCDay() === 1;
}

function johannesburgToday() {
  const parts = new Intl.DateTimeFormat("en-ZA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function Button({ children, className = "", variant = "gold", ...props }) {
  return <button className={`button button--${variant} ${className}`} {...props}>{children}</button>;
}

function Header({ onBook, onAdmin, pricesPage = false }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  return (
    <header className={`site-header ${pricesPage ? "site-header--solid" : ""}`}>
      <a className="brand" href={pricesPage ? "/" : "#home"} aria-label="The Cartel Barber home" onClick={closeMenu}>
        <img src={asset("cartel-barber-logo.jpeg")} alt="The Cartel Barber logo" />
        <span>THE <b>CARTEL</b><small>BARBER STUDIO</small></span>
      </a>
      <button className="menu-toggle" aria-label={menuOpen ? "Close menu" : "Open menu"} onClick={() => setMenuOpen(!menuOpen)}>
        {menuOpen ? <X size={21} /> : <Menu size={21} />}
      </button>
      <nav className={`main-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
        <a href={pricesPage ? "/#story" : "#story"} onClick={closeMenu}>Our story</a>
        <a href={pricesPage ? "/#services" : "#services"} onClick={closeMenu}>Services</a>
        <a href="/prices.html" aria-current={pricesPage ? "page" : undefined} onClick={closeMenu}>Prices</a>
        <a href={pricesPage ? "/#gallery" : "#gallery"} onClick={closeMenu}>The gallery</a>
        <a href={pricesPage ? "/#contact" : "#contact"} onClick={closeMenu}>Find us</a>
        <Button className="nav-book" onClick={() => { closeMenu(); onBook(); }}>Book a cut <ArrowUpRight size={15} /></Button>
      </nav>
      <button className="admin-link" onClick={onAdmin} aria-label="Open barber dashboard">ADMIN</button>
    </header>
  );
}

function SectionHeading({ eyebrow, title, copy, light = false }) {
  const formattedTitle = typeof title === "string" ? title.replace(/\\n/g, "\n") : title;
  return <div className={`section-heading ${light ? "section-heading--light" : ""}`}>
    <span className="eyebrow"><i />{eyebrow}</span>
    <h2>{formattedTitle}</h2>
    {copy && <p>{copy}</p>}
  </div>;
}

function BookingModal({ open, onClose, services, initialService, servicesReady, servicesError }) {
  const captchaContainer = useRef(null);
  const captchaWidget = useRef(null);
  const submitLock = useRef(false);
  const bookingRequestId = useRef("");
  const [form, setForm] = useState({ name: "", phone: "", email: "", service: "", date: "", time: "", notes: "" });
  const [available, setAvailable] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaStatus, setCaptchaStatus] = useState("idle");
  const [captchaErrorMessage, setCaptchaErrorMessage] = useState("");
  const [captchaRetry, setCaptchaRetry] = useState(0);
  const today = johannesburgToday();

  useEffect(() => {
    if (!open) return;
    bookingRequestId.current = crypto.randomUUID();
    setForm({ name: "", phone: "", email: "", service: initialService ?? "", date: "", time: "", notes: "" });
    setAvailable([]);
    setMessage("");
    setConfirmed(false);
  }, [open, initialService]);

  useEffect(() => {
    if (!open) return;
    setAvailable([]);
    if (!form.service) {
      setMessage(servicesError || "");
      setAvailabilityLoading(false);
      return;
    }
    if (!servicesReady) {
      setMessage("Loading services...");
      setAvailabilityLoading(false);
      return;
    }
    const selectedService = services.find((service) => service.id === form.service);
    if (!selectedService || !Number.isInteger(Number(selectedService.duration)) || Number(selectedService.duration) <= 0) {
      setMessage(servicesError || "This service does not have a valid duration yet.");
      setAvailabilityLoading(false);
      return;
    }
    if (!form.date) {
      setMessage("");
      setAvailabilityLoading(false);
      return;
    }
    if (isMonday(form.date)) {
      setMessage("The studio is closed on Mondays.");
      setAvailabilityLoading(false);
      return;
    }
    if (!supabase) {
      setMessage("Preview mode: connect Supabase to load real availability.");
      setAvailabilityLoading(false);
      return;
    }
    let active = true;
    const refreshAvailability = async () => {
      setAvailabilityLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke("book-appointment", {
          body: { action: "availability", date: form.date, serviceId: form.service },
        });
        if (!active) return;
        if (error) {
          setAvailable([]);
          if (error.name === "FunctionsFetchError") {
            setMessage("Network error: couldn't reach the availability service. Check your connection and try again.");
            return;
          }
          const serverMessage = await readFunctionError(error);
          if (!active) return;
          setMessage(serverMessage || "Couldn't load times just now. Please try again.");
        } else if (data?.error) {
          setAvailable([]);
          setMessage(data.error);
        } else {
          setAvailable(Array.isArray(data?.times) ? data.times : []);
          setMessage("");
        }
      } catch {
        if (!active) return;
        setAvailable([]);
        setMessage("Network error: couldn't reach the availability service. Check your connection and try again.");
      } finally {
        if (active) setAvailabilityLoading(false);
      }
    };
    void refreshAvailability();
    const channel = supabase.channel("booking-availability", { config: { private: true } })
      .on("broadcast", { event: "availability_changed" }, ({ payload }) => {
        if (payload?.date === form.date) void refreshAvailability();
      })
      .subscribe();
    const refreshOnFocus = () => { void refreshAvailability(); };
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshOnFocus);
      void supabase.removeChannel(channel);
    };
  }, [open, form.date, form.service, services, servicesReady, servicesError]);

  useEffect(() => {
    if (!open || !requiresTurnstile || !turnstileSiteKey || !captchaContainer.current) return;
    let active = true;
    setCaptchaToken("");
    setCaptchaStatus("loading");
    setCaptchaErrorMessage("");

    const renderWidget = (turnstile) => {
      if (!active || !captchaContainer.current || captchaWidget.current !== null) return;
      try {
        captchaWidget.current = turnstile.render(captchaContainer.current, {
          sitekey: turnstileSiteKey,
          action: "booking",
          retry: "never",
          "refresh-expired": "manual",
          "refresh-timeout": "manual",
          callback: (token) => {
            if (!active || typeof token !== "string" || !token) return;
            setCaptchaToken(token);
            setCaptchaStatus("verified");
            setCaptchaErrorMessage("");
          },
          "expired-callback": () => {
            if (!active) return;
            setCaptchaToken("");
            setCaptchaStatus("expired");
            setCaptchaErrorMessage("");
            try {
              if (captchaWidget.current !== null) turnstile.reset(captchaWidget.current);
            } catch {
              setCaptchaStatus("error");
              setCaptchaErrorMessage("Verification expired and could not reset. Retry the security check.");
            }
          },
          "timeout-callback": () => {
            if (!active) return;
            setCaptchaToken("");
            setCaptchaStatus("expired");
            setCaptchaErrorMessage("");
            try {
              if (captchaWidget.current !== null) turnstile.reset(captchaWidget.current);
            } catch {
              setCaptchaStatus("error");
              setCaptchaErrorMessage("Verification timed out and could not reset. Retry the security check.");
            }
          },
          "error-callback": (errorCode) => {
            if (!active) return;
            setCaptchaToken("");
            setCaptchaStatus("error");
            const code = String(errorCode ?? "");
            if (code === "110200") {
              setCaptchaErrorMessage("This hostname is not allowed by the Turnstile widget. Add localhost to its Hostname Management list.");
            } else if (code === "200500") {
              setCaptchaErrorMessage("Cloudflare's challenge could not load. Check DNS or network access to challenges.cloudflare.com.");
            } else if (code === "110100" || code === "110110") {
              setCaptchaErrorMessage("The Turnstile site key is invalid or unknown. Check the key in Cloudflare.");
            } else {
              setCaptchaErrorMessage("Turnstile reported an error. Check the widget configuration and retry.");
            }
          },
        });
        setCaptchaStatus("ready");
      } catch {
        setCaptchaStatus("error");
        setCaptchaErrorMessage("The Turnstile widget could not render. Check the site key and hostname configuration.");
      }
    };

    loadTurnstileApi()
      .then(renderWidget)
      .catch(() => {
        if (active) {
          setCaptchaStatus("error");
          setCaptchaErrorMessage("The Turnstile script could not load. Check network access to challenges.cloudflare.com.");
        }
      });

    return () => {
      active = false;
      if (captchaWidget.current !== null) {
        const widget = captchaWidget.current;
        captchaWidget.current = null;
        try {
          if (window.turnstile) window.turnstile.remove(widget);
        } catch {
          console.error("Could not remove the Turnstile widget.");
        }
      }
      setCaptchaToken("");
      setCaptchaStatus("idle");
      setCaptchaErrorMessage("");
    };
  }, [open, captchaRetry]);

  if (!open) return null;
  const selectedService = services.find((service) => service.id === form.service);
  const selectedServiceHasDuration = Number.isInteger(Number(selectedService?.duration)) && Number(selectedService?.duration) > 0;
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const resetCaptcha = () => {
    setCaptchaToken("");
    if (captchaWidget.current === null || !window.turnstile) {
      setCaptchaStatus("error");
      setCaptchaErrorMessage("The verification widget is unavailable. Retry the security check.");
      return;
    }
    try {
      window.turnstile.reset(captchaWidget.current);
      setCaptchaStatus("ready");
      setCaptchaErrorMessage("");
    } catch {
      setCaptchaStatus("error");
      setCaptchaErrorMessage("The verification widget could not reset. Retry the security check.");
    }
  };
  const retryCaptcha = () => {
    setMessage("");
    setCaptchaErrorMessage("");
    if (captchaWidget.current !== null && window.turnstile) {
      try {
        window.turnstile.reset(captchaWidget.current);
        setCaptchaToken("");
        setCaptchaStatus("ready");
        return;
      } catch {
        setCaptchaStatus("error");
        setCaptchaErrorMessage("The verification widget could not reset. Reload the challenge and retry.");
      }
    }
    setCaptchaToken("");
    setCaptchaRetry((attempt) => attempt + 1);
  };
  const submit = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setBusy(true);
    setMessage("");
    let verificationSubmitted = false;
    try {
      if (!form.service || !form.time || !form.date) {
        setMessage("Choose a service, date and available time to continue.");
        return;
      }
      if (!selectedServiceHasDuration) {
        setMessage("This service is missing a valid duration. Please choose another service or try again later.");
        return;
      }
      if (!supabase) {
        setMessage("Preview mode: connect Supabase to save this booking and load real availability.");
        return;
      }
      if (requiresTurnstile && (!turnstileSiteKey || !captchaToken)) {
        setMessage(!turnstileSiteKey ? "Booking verification is not configured yet." : "Complete the verification before continuing.");
        return;
      }
      verificationSubmitted = requiresTurnstile;
      const { data, error } = await supabase.functions.invoke("book-appointment", {
        body: {
          action: "book",
          name: form.name,
          phone: form.phone,
          email: form.email,
          serviceId: form.service,
          date: form.date,
          time: form.time,
          notes: form.notes,
          ...(requiresTurnstile ? { captchaToken } : {}),
          bookingRequestId: bookingRequestId.current,
        },
      });
      if (error) {
        if (error.name === "FunctionsFetchError") {
          setMessage("Network error: couldn't reach the booking service. Check your connection and try again.");
          return;
        }
        setMessage(await readFunctionError(error) || "The booking service returned an error. Please try again.");
        return;
      }
      if (data?.error) {
        setMessage(data.error);
        return;
      }
      setConfirmed(true);
    } catch {
      setMessage("We couldn't send your request. Please check your connection and try again.");
    } finally {
      if (verificationSubmitted) resetCaptcha();
      setBusy(false);
      submitLock.current = false;
    }
  };
  const close = () => { onClose(); setTimeout(() => { setConfirmed(false); setMessage(""); }, 250); };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section className="booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-title">
      <button className="modal-close" onClick={close} aria-label="Close booking"><X size={20} /></button>
      {confirmed ? <div className="booking-success">
        <span className="success-mark"><Check size={26} /></span>
        <span className="eyebrow"><i />YOU'RE IN</span>
        <h2 id="booking-title">Your chair is waiting.</h2>
        <p>We've received your request for <b>{form.date}</b> at <b>{form.time}</b>. The Cartel Barber will be in touch to confirm.</p>
        <Button onClick={close}>Back to the studio <ArrowRight size={16} /></Button>
      </div> : <>
        <span className="eyebrow"><i />THE FIRST STEP</span>
        <h2 id="booking-title">Book your chair.</h2>
        <p className="modal-intro">Choose your cut and a time that works. We'll take it from here.</p>
        <form className="booking-form" onSubmit={submit}>
          <label>Full name<input autoComplete="name" required value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="Your name" /></label>
          <div className="form-row">
            <label>Phone number<input autoComplete="tel" required type="tel" value={form.phone} onChange={(e) => update("phone", e.target.value)} placeholder="+27 ..." /></label>
            <label>Email address<input autoComplete="email" required type="email" value={form.email} onChange={(e) => update("email", e.target.value)} placeholder="you@email.com" /></label>
          </div>
          <label>Your service<select required value={form.service} onChange={(e) => { update("service", e.target.value); update("time", ""); }}>
            <option value="">Choose a cut</option>{services.map((service) => <option value={service.id} key={service.id}>{service.name} · R{service.price}{service.duration ? ` · ${service.duration} min` : ""}</option>)}
          </select></label>
          {selectedService && <div className="form-service-details">
            <strong>Price: R{selectedService.price}</strong>
            {selectedServiceHasDuration && <small>Appointment length: {selectedService.duration} minutes</small>}
          </div>}
          <div className="form-row">
            <label>Appointment date<input required type="date" min={today} value={form.date} disabled={!form.service || !selectedServiceHasDuration || !servicesReady} onChange={(e) => { update("date", e.target.value); update("time", ""); setMessage(""); }} /></label>
            <label>Available time<select required value={form.time} disabled={!form.service || !form.date || !selectedServiceHasDuration || availabilityLoading || available.length === 0} onChange={(e) => update("time", e.target.value)}>
              <option value="">{availabilityLoading ? "Checking times..." : "Choose a time"}</option>{available.map((time) => <option key={time} value={time}>{time}</option>)}
            </select></label>
          </div>
          {form.service && form.date && !availabilityLoading && available.length === 0 && !message && <p className="form-message" role="status">No starting times are available for this service on that date. Please choose another date.</p>}
          <label>Anything we should know? <span className="optional">OPTIONAL</span><textarea rows="2" maxLength="500" value={form.notes} onChange={(e) => update("notes", e.target.value)} placeholder="Your preferred style, details for your barber..." /></label>
          {requiresTurnstile && (turnstileSiteKey ? <>
            <div className="turnstile-widget" ref={captchaContainer} />
            {captchaStatus === "loading" && <p className="verification-status" role="status">Loading secure verification...</p>}
            {captchaStatus === "ready" && <p className="verification-status" role="status">Complete the security check to request an appointment.</p>}
            {captchaStatus === "verified" && <p className="verification-status" role="status">Verification complete. You can submit your request.</p>}
            {captchaStatus === "expired" && <p className="form-message" role="alert">Verification expired. Please complete it again.</p>}
            {captchaStatus === "error" && <div className="verification-error">
              <p className="form-message" role="alert">{captchaErrorMessage || "Verification could not load or complete. Check your connection and retry."}</p>
              <button type="button" className="verification-retry" onClick={retryCaptcha}>Retry verification</button>
            </div>}
          </> : <p className="form-message" role="alert">Booking verification is not configured yet.</p>)}
          {message && <p className="form-message" role="alert">{message}</p>}
          <Button type="submit" disabled={busy || (requiresTurnstile && !captchaToken)}>{busy ? "Sending request..." : "Request appointment"}<ArrowRight size={16} /></Button>
          <small className="form-footnote"><ShieldCheck size={14} /> Your details are only shared with the barber.</small>
        </form>
      </>}
    </section>
  </div>;
}

function Gallery({ onImage }) {
  return <div className="gallery-grid">
    {photos.map((photo, index) => <button className={`gallery-tile gallery-tile--${index + 1}`} key={photo.src || photo.file} onClick={() => onImage(photo)} aria-label={`View ${photo.title}`}>
      <img src={photo.src || asset(photo.file)} alt={photo.title} loading="lazy" />
      <span className="gallery-caption"><small>{photo.tag}</small><b>{photo.title}</b><ArrowUpRight size={17} /></span>
    </button>)}
  </div>;
}

function ServiceTable({ category, onBook, bookable, dark = false }) {
  return <article className={`service-table-card ${dark ? "service-table-card--dark" : ""}`}>
    <h2 className="service-category-title">{category.title}</h2>
    <table className="service-table">
      <thead><tr><th scope="col">Service</th><th scope="col">Price</th><th scope="col">Book</th></tr></thead>
      <tbody>{category.services.map((service) => <tr key={service.id}>
        <th scope="row">
          {service.name.startsWith(category.prefix) ? service.name.slice(category.prefix.length).trim() : service.name}
          {service.description && <span className="service-table-description">{service.description}</span>}
          {service.duration != null && Number(service.duration) > 0 && <span className="service-table-description">{service.duration} min</span>}
        </th>
        <td className="service-table-price">R{service.price}</td>
        <td className="service-table-action"><button className="service-book" disabled={!bookable} onClick={() => onBook(service.id)} aria-label={`Book ${service.name}`}>Book <ArrowUpRight size={14} /></button></td>
      </tr>)}</tbody>
    </table>
  </article>;
}

function BarberContact() {
  return <section className="barber-contact" aria-labelledby="barber-contact-title">
    <div>
      <span className="eyebrow"><i />MEET YOUR BARBER</span>
      <h2 id="barber-contact-title">KATLEGO MALEKA</h2>
      <p className="barber-nickname">(Katgaiger)</p>
      <dl>
        <div><dt>PHONE</dt><dd>069 763 7737</dd></div>
      </dl>
      <div className="barber-contact-actions">
        <a href="tel:+27697637737">Call Katlego</a>
        <a href="https://wa.me/27697637737" target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
    </div>
  </section>;
}

function PricesPage({ services, servicesReady, servicesError, onBook }) {
  const displayServices = servicesError ? initialServices : services;
  const canBook = !servicesError;
  const categories = groupServicesByCategory(displayServices);
  return <main className="prices-page">
    <section className="prices-content section-pad">
      <div className="prices-heading">
        <SectionHeading eyebrow="THE OFFICIAL MENU" title="CLEAR PRICES.\nQUALITY CUTS." copy="Every service and price, clearly set out before you book." />
        <Button onClick={() => onBook()}>Book a cut <ArrowUpRight size={16} /></Button>
      </div>
      {!servicesReady ? <p className="prices-message">Loading service prices...</p> : <>
        {servicesError && <p className="prices-message prices-message--warning" role="status">Live prices are temporarily unavailable. Showing the official prices; online booking is unavailable until the service connection is restored.</p>}
        {displayServices.length === 0 ? <p className="prices-message">No active services are available right now.</p>
          : <div className="price-categories">{categories.map((category) => <ServiceTable key={category.prefix || category.title} category={category} onBook={onBook} bookable={canBook} dark />)}</div>}
      </>}
      <BarberContact />
    </section>
  </main>;
}

function App() {
  const pricesPage = window.location.pathname.endsWith("/prices.html");
  const [bookingOpen, setBookingOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(window.location.hash === "#admin");
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedService, setSelectedService] = useState("");
  const [services, setServices] = useState(supabase ? [] : initialServices);
  const [servicesReady, setServicesReady] = useState(!supabase);
  const [servicesError, setServicesError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.from("services").select("id,name,description,price,duration,image").eq("active", true).order("sort_order")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setServices([]);
          setServicesError("Services are temporarily unavailable. Please try again later.");
        } else if (!data?.length) {
          setServices([]);
          setServicesError("There are no active services available to book right now.");
        } else {
          setServices(data ?? []);
          setServicesError("");
        }
        setServicesReady(true);
      })
      .catch(() => {
        if (!active) return;
        setServices([]);
        setServicesError("Services are temporarily unavailable. Please try again later.");
        setServicesReady(true);
      });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const reveal = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("is-visible"); reveal.unobserve(entry.target); }
    }), { threshold: 0.12 });
    document.querySelectorAll(".reveal").forEach((element) => reveal.observe(element));
    return () => reveal.disconnect();
  }, [adminOpen]);
  useEffect(() => {
    document.body.classList.toggle("has-overlay", bookingOpen || Boolean(selectedImage));
    return () => document.body.classList.remove("has-overlay");
  }, [bookingOpen, selectedImage]);
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      if (bookingOpen) setBookingOpen(false);
      else if (selectedImage) setSelectedImage(null);
      else if (adminOpen) setAdminOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [bookingOpen, selectedImage, adminOpen]);

  const openBooking = (serviceId) => {
    setSelectedService(serviceId ?? "");
    setBookingOpen(true);
  };
  const moveGallery = (direction) => {
    const current = photos.findIndex((photo) => (photo.src || photo.file) === (selectedImage?.src || selectedImage?.file));
    setSelectedImage(photos[(current + direction + photos.length) % photos.length]);
  };
  const displayServices = servicesError ? initialServices : services;
  const serviceCategories = groupServicesByCategory(displayServices);

  if (adminOpen) return <Suspense fallback={<div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#171715", color: "#c8a86f", fontSize: "12px" }}>Loading barber dashboard…</div>}>
    <AdminDashboard onClose={() => setAdminOpen(false)} setPublicServices={setServices} />
  </Suspense>;
  return <>
    <Header onBook={() => openBooking()} onAdmin={() => setAdminOpen(true)} pricesPage={pricesPage} />
    {pricesPage ? <PricesPage services={services} servicesReady={servicesReady} servicesError={servicesError} onBook={openBooking} /> : <main>
      <section className="hero" id="home">
        <div className="hero-shade" />
        <div className="hero-grain" />
        <div className="hero-logo"><img src={asset("logo-of-cartel.jpeg")} alt="The Cartel Barber logo" /></div>
        <div className="hero-content"><span className="eyebrow"><i />THE CARTEL BARBER · PRECISION CRAFT</span>
          <h1>LOOK SHARP.<br /><span>FEEL CONFIDENT.</span></h1>
          <p>More than a haircut. It's a statement of style, confidence and precision.</p>
          <div className="hero-actions"><Button onClick={() => openBooking()}>Book your appointment <ArrowUpRight size={17} /></Button><a className="text-link" href="#services">Explore our services <ArrowDown size={15} /></a></div>
        </div>
        <div className="hero-side-note"><span>01</span><i />PRECISION, NOT COMPROMISE</div>
        <div className="hero-bottom"><span>BARBERING, REFINED.</span><span>SCROLL TO DISCOVER <ArrowDown size={14} /></span><span>THE CARTEL STANDARD</span></div>
      </section>

      <div className="ticker" aria-label="The Cartel Barber, precision with every cut"><div>{Array.from({ length: 4 }, (_, i) => <span key={i}>THE CARTEL STANDARD <Scissors size={15} /> PRECISION WITH EVERY CUT <span className="ticker-star">✳</span></span>)}</div></div>

      <section className="story section-pad" id="story"><div className="story-images reveal"><img className="story-main" src={asset("WhatsApp Image 2026-12-05 at 11.32.31 (3).jpeg")} alt="Barber carefully working on a client's fade" loading="lazy" /><div className="story-inset"><img src={asset("WhatsApp Image 2026-12-05 at 11.39.21 (1).jpeg")} alt="Freshly shaped textured haircut" loading="lazy" /><span>CRAFTED BY HAND<br /><b>WORN WITH CONFIDENCE</b></span></div><div className="story-stamp"><Scissors size={23} /><span>THE CARTEL<br /><b>BARBER STUDIO</b></span></div></div>
        <div className="story-copy reveal"><SectionHeading eyebrow="OUR POINT OF VIEW" title={<>WHERE STYLE<br />MEETS PRECISION.</>} /><p className="story-lead">A good cut changes how you carry yourself. We know because we care about every detail that gets you there.</p><p>At The Cartel Barber, every line has intention. Our chair is a place for considered craft, honest conversation and a finish that feels like you. No shortcuts. No one-size-fits-all. Just skilled hands and standards that stay sharp.</p><a className="under-link" href="#gallery">See the work <ArrowUpRight size={16} /></a></div>
      </section>

      <section className="services section-pad" id="services"><div className="services-head reveal"><SectionHeading eyebrow="THE MENU" title="THE RIGHT CUT.\nYOUR KIND OF DETAIL." copy="Sharp fades, clean lines and the small details that make the whole look." /><a className="price-note" href="/prices.html">View all prices <ArrowUpRight size={15} /></a></div>
        {!servicesReady ? <p className="services-message">Loading services...</p>
          : <>{servicesError && <p className="services-message services-message--warning" role="status">Live prices are temporarily unavailable. Showing the official prices; online booking is unavailable until the service connection is restored.</p>}
            {displayServices.length === 0 ? <p className="services-message">No active services are available right now.</p>
              : <div className="service-grid">{serviceCategories.map((category) => <ServiceTable key={category.prefix || category.title} category={category} onBook={openBooking} bookable={!servicesError} />)}</div>}
          </>}
      </section>

      <section className="statement"><div className="statement-photo"><img src={asset("WhatsApp Image 2026-12-05 at 11.39.21.jpeg")} alt="Fresh Cartel Barber haircut, finished with a clean line-up" loading="lazy" /></div><div className="statement-copy reveal"><span className="eyebrow"><i />CUT WITH INTENTION</span><h2>GOOD TASTE.<br /><em>BETTER</em> CRAFT.</h2><p>From the first consultation to the last brush-off, every visit is built around you.</p><a href="#gallery" className="circle-link" aria-label="Explore the haircut gallery"><ArrowUpRight size={22} /></a><span className="statement-index">THE CARTEL / 002</span></div></section>

      <section className="gallery-section section-pad" id="gallery"><div className="gallery-head reveal"><SectionHeading eyebrow="THE WORK SPEAKS" title="FRESH FROM THE CHAIR." copy="Real cuts. Real clients. Every finish, a little different." /><span className="gallery-count">01 — {String(photos.length).padStart(2, "0")}<br /><small>THE CARTEL ARCHIVE</small></span></div><Gallery onImage={setSelectedImage} /><div className="gallery-foot"><span>ALL CUTS, NO SHORTCUTS.</span><a href="#contact">Your turn in the chair <ArrowUpRight size={15} /></a></div></section>

      <section className="reasons section-pad"><SectionHeading eyebrow="THE CARTEL DIFFERENCE" title="THE DETAILS ARE THE STANDARD." copy="Come in for the cut. Come back for everything around it." light /><div className="reason-grid"><article><span>01</span><Scissors /><h3>Barbers who listen.</h3><p>Your style, your call. Our hands bring the idea to life.</p></article><article><span>02</span><Sparkles /><h3>Precision, every time.</h3><p>Clean blends and sharp outlines, never rushed.</p></article><article><span>03</span><ShieldCheck /><h3>A chair that feels right.</h3><p>Fresh tools, an easy atmosphere and good conversation.</p></article><article><span>04</span><Star /><h3>Quality, fairly priced.</h3><p>Premium attention, with the price clear before you sit down.</p></article></div></section>

      <section className="reviews section-pad"><div className="reviews-top"><SectionHeading eyebrow="THE PROMISE" title="WHAT YOU CAN EXPECT." /><div className="review-rating"><div>YOUR STYLE. YOUR DETAIL.</div><b>A CONSIDERED CHAIR EXPERIENCE.</b><span>Clear booking, careful craft, and a finish that feels like you.</span></div></div><div className="review-row"><blockquote><div className="stars">01</div><p>Choose your cut clearly, with prices and appointment lengths visible before you book.</p><footer>BEFORE YOU ARRIVE <span>BOOKING MADE SIMPLE</span></footer></blockquote><blockquote><div className="stars">02</div><p>Arrive knowing the work will be approached with patience, precision and attention.</p><footer>IN THE CHAIR <span>CRAFT OVER SHORTCUTS</span></footer></blockquote><blockquote><div className="stars">03</div><p>Leave with a clean finish that fits your style and practical advice for keeping it fresh.</p><footer>AFTER THE CUT <span>CONFIDENCE IN THE DETAIL</span></footer></blockquote></div></section>

      <section className="contact section-pad" id="contact"><div className="contact-copy reveal"><SectionHeading eyebrow="COME THROUGH" title="YOUR CHAIR\nIS WAITING." copy="Good cuts. Good people. Find your way to The Cartel." /><div className="contact-details"><div><MapPin size={18} /><span><b>THE STUDIO</b><small>Location shared when you book</small></span></div><div><Clock3 size={18} /><span><b>OPENING HOURS</b><small>Tuesday – Sunday · By appointment</small></span></div><div><MessageCircle size={18} /><span><b>BOOKINGS & ENQUIRIES</b><small>Get in touch via your appointment request</small></span></div></div><Button onClick={() => openBooking()}>Find your time <ArrowUpRight size={16} /></Button><BarberContact /></div><div className="contact-visual"><img src={asset("WhatsApp Image 2026-12-05 at 11.32.31 (2).jpeg")} alt="The founder at work, cutting a client's hair" loading="lazy" /><div className="contact-overlay"><span>THE <b>FOUNDER</b></span></div></div></section>
    </main>}
    <footer className="site-footer"><div className="footer-main"><a className="footer-brand" href="/"><img src={asset("cartel-barber-logo.jpeg")} alt="The Cartel Barber logo" /><span>THE CARTEL<small>BARBER STUDIO</small></span></a><p>Precision with every cut.<br />Confidence in every detail.</p><div className="footer-links"><span>EXPLORE</span><a href="/#story">Our story</a><a href="/#services">Services</a><a href="/prices.html">Prices</a><a href="/#gallery">Gallery</a><a href="/#contact">Find us</a></div><div className="footer-social"><span>FOLLOW THE CARTEL</span><a href="https://www.instagram.com/thecartelbarber/" target="_blank" rel="noreferrer" aria-label="Instagram @thecartelbarber"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg><span>@thecartelbarber</span></a><a href="https://www.tiktok.com/@thecartelbarber" target="_blank" rel="noreferrer" aria-label="TikTok @thecartelbarber"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.6 5.82a4.37 4.37 0 0 1-2.67-4.03H10.6v12.7a2.54 2.54 0 1 1-2.54-2.54c.28 0 .56.05.82.14V8.85a6.1 6.1 0 1 0 5.3 6.04V8.43a7.67 7.67 0 0 0 4.5 1.45V6.54c-.7 0-1.42-.22-2.08-.72Z" fill="currentColor" /></svg><span>@thecartelbarber</span></a></div><Button onClick={() => openBooking()}>Book a cut <ArrowUpRight size={16} /></Button></div><div className="footer-bottom"><span>© {new Date().getFullYear()} THE CARTEL BARBER. BUILT ON GOOD TASTE.</span><button onClick={() => setAdminOpen(true)}>BARBER LOGIN <ArrowUpRight size={13} /></button><a href={pricesPage ? "/#home" : "#home"}>BACK TO TOP <ArrowDown className="back-top" size={13} /></a></div></footer>
    <BookingModal open={bookingOpen} onClose={() => setBookingOpen(false)} services={services} initialService={selectedService} servicesReady={servicesReady} servicesError={servicesError} />
    {selectedImage && <div className="lightbox" role="dialog" aria-modal="true" aria-label={`Gallery image: ${selectedImage.title}`} onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedImage(null); }}><button className="lightbox-close" onClick={() => setSelectedImage(null)} aria-label="Close image"><X /></button><button className="lightbox-arrow lightbox-arrow--left" onClick={() => moveGallery(-1)} aria-label="Previous image"><ArrowLeft /></button><figure><img src={selectedImage.src || asset(selectedImage.file)} alt={selectedImage.title} /><figcaption><span>{selectedImage.tag}</span><b>{selectedImage.title}</b></figcaption></figure><button className="lightbox-arrow lightbox-arrow--right" onClick={() => moveGallery(1)} aria-label="Next image"><ArrowRight /></button></div>}
  </>;
}

export default App;