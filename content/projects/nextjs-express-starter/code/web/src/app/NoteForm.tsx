"use client";

import { useActionState, useEffect, useRef } from "react";

import { addNote, type FormState } from "./actions";

export function NoteForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addNote, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="card form" noValidate>
      <label>
        Title
        <input name="title" maxLength={200} required aria-invalid={!!state.fields?.title} aria-describedby="title-error" />
      </label>
      {state.fields?.title ? (
        <p id="title-error" className="error">
          {state.fields.title}
        </p>
      ) : null}
      <label>
        Body
        <textarea name="body" rows={3} maxLength={10000} />
      </label>
      {state.error && !state.fields ? <p className="error" role="alert">{state.error}</p> : null}
      <button disabled={pending}>{pending ? "Saving…" : "Add note"}</button>
    </form>
  );
}
