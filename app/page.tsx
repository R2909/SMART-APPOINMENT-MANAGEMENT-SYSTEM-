"use client";

import type { FormEvent } from "react";
import { useState } from "react";

import { createClient } from "@/lib/supabase/client";

const SERVICES = [
  "General Checkup",
  "Dental Checkup",
  "Physiotherapy",
  "Haircut",
];

export default function AppointmentsPage() {
  const [service, setService] = useState("General Checkup");
  const [scheduledAt, setScheduledAt] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [status, setStatus] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmitting(true);
    setStatus("");

    const supabase = createClient();
    const { error } = await supabase.from("appointments").insert({
      service,
      scheduled_at: scheduledAt,
      client_name: clientName,
      client_phone: clientPhone,
    });

    if (error) {
      alert(`Failed to book appointment: ${error.message}`);
    } else {
      setStatus("Appointment booked!");
    }

    setIsSubmitting(false);
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>
        Service
        <select value={service} onChange={(e) => setService(e.target.value)}>
          {SERVICES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>

      <label>
        Scheduled at
        <input
          type="datetime-local"
          value={scheduledAt}
          onChange={(e) => setScheduledAt(e.target.value)}
        />
      </label>

      <label>
        Name
        <input
          type="text"
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
        />
      </label>

      <label>
        Phone
        <input
          type="tel"
          value={clientPhone}
          onChange={(e) => setClientPhone(e.target.value)}
        />
      </label>

      <button type="submit" disabled={isSubmitting}>
        Book appointment
      </button>

      {status && <p role="status">{status}</p>}
    </form>
  );
}
