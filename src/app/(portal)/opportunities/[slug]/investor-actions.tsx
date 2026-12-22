"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { ENQUIRY_TOPIC_LABELS, ENQUIRY_TOPICS } from "@/lib/portal/investor-rules";
import { type FormState, registerInterestAction, sendEnquiryAction, signNdaAction } from "./actions";

type Props = {
  slug: string;
  propertyName: string;
  referenceCode: string;
  price: string;
  priceLabel: string;
  keyLine: string;
  interestRegisteredOn: string | null;
  ndaSignedOn: string | null;
  downloads: number;
  lastEnquiryOn: string | null;
  investor: { name: string; email: string; company: string | null };
  teamName: string;
};

/** Sidebar with the investor journeys: register interest, NDA and Investment Memorandum, and enquiries. */
export function InvestorActions(props: Props) {
  const router = useRouter();
  const ndaDialog = useRef<HTMLDialogElement>(null);
  const enquiryDialog = useRef<HTMLDialogElement>(null);
  // A new key each time a dialog opens gives it a fresh form
  const [ndaKey, setNdaKey] = useState(0);
  const [enquiryKey, setEnquiryKey] = useState(0);
  const memorandumHref = `/api/investment-memorandum/${props.slug}`;

  const open = (dialog: HTMLDialogElement | null, reset: () => void) => {
    reset();
    dialog?.showModal();
  };

  return (
    <div className="border border-kf-line bg-white">
      <div className="border-b border-kf-line p-6">
        <p className="text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">{props.priceLabel}</p>
        <p className="mt-1 font-serif text-4xl">{props.price}</p>
        <p className="mt-2 text-sm text-kf-muted">{props.keyLine}</p>
      </div>

      <div className="space-y-4 p-6">
        {!props.ndaSignedOn && <RegisterInterest slug={props.slug} registeredOn={props.interestRegisteredOn} />}

        <div className={props.ndaSignedOn ? "" : "border-t border-kf-line pt-4"}>
          <h2 className="text-sm font-semibold">Investment Memorandum</h2>
          {props.ndaSignedOn ? (
            <>
              <a
                href={memorandumHref}
                download
                onClick={() => setTimeout(() => router.refresh(), 1500)}
                className={buttonClasses("primary", "md", "mt-3 w-full justify-center")}
              >
                Download Investment Memorandum
              </a>
              <p className="mt-2 text-xs text-kf-muted">
                Confidentiality agreement signed {props.ndaSignedOn}
                {props.downloads > 0 && ` · downloaded ${props.downloads} ${props.downloads === 1 ? "time" : "times"}`}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-kf-muted">Sign the confidentiality agreement to unlock the full memorandum.</p>
              <Button className="mt-3 w-full justify-center" onClick={() => open(ndaDialog.current, () => setNdaKey((k) => k + 1))}>
                Request access (sign NDA)
              </Button>
            </>
          )}
        </div>

        <div className="border-t border-kf-line pt-4">
          <h2 className="text-sm font-semibold">Speak to Knight Frank</h2>
          <p className="mt-1 text-sm text-kf-muted">{props.teamName}</p>
          <Button
            variant="outline"
            className="mt-3 w-full justify-center"
            onClick={() => open(enquiryDialog.current, () => setEnquiryKey((k) => k + 1))}
          >
            Speak to Knight Frank
          </Button>
          {props.lastEnquiryOn && <p className="mt-2 text-xs text-kf-muted">Your last enquiry was sent {props.lastEnquiryOn}.</p>}
        </div>

        <p className="border-t border-kf-line pt-4 text-xs text-kf-muted">
          Quote reference <span className="font-medium text-kf-charcoal">{props.referenceCode}</span> in any correspondence.
        </p>
      </div>

      <Modal ref={ndaDialog} title="Confidentiality agreement">
        <NdaForm key={ndaKey} {...props} memorandumHref={memorandumHref} onClose={() => ndaDialog.current?.close()} />
      </Modal>
      <Modal ref={enquiryDialog} title="Speak to Knight Frank">
        <EnquiryForm key={enquiryKey} {...props} onClose={() => enquiryDialog.current?.close()} />
      </Modal>
    </div>
  );
}

/** One-click lead for investors who want updates before committing to an NDA. */
function RegisterInterest({ slug, registeredOn }: { slug: string; registeredOn: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerInterestAction.bind(null, slug), {});

  if (registeredOn) {
    return (
      <div className="flex gap-3 bg-kf-stone p-4 text-sm" role="status">
        <svg aria-hidden viewBox="0 0 16 16" className="mt-0.5 h-4 w-4 shrink-0 text-kf-red">
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        <p>
          <span className="font-semibold">Interest registered</span> on {registeredOn}. The deal team will keep you updated on this
          opportunity.
        </p>
      </div>
    );
  }

  return (
    <form action={action}>
      <h2 className="text-sm font-semibold">Interested, but not ready to sign?</h2>
      <p className="mt-1 text-sm text-kf-muted">Register your interest in one click and the deal team will keep you updated.</p>
      {state.status === "error" && (
        <div className="mt-3">
          <Alert tone="error">{state.message}</Alert>
        </div>
      )}
      <Button type="submit" variant="outline" disabled={pending} className="mt-3 w-full justify-center">
        {pending ? "Registering…" : "Register interest"}
      </Button>
    </form>
  );
}

function Modal({ ref, title, children }: { ref: React.Ref<HTMLDialogElement>; title: string; children: React.ReactNode }) {
  return (
    <dialog
      ref={ref}
      aria-label={title}
      // A click on the backdrop lands on the dialog element itself
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg bg-white p-0 text-kf-charcoal shadow-2xl backdrop:bg-kf-charcoal/50"
    >
      <div className="max-h-[85vh] overflow-y-auto p-7">
        <h2 className="font-serif text-2xl">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

function NdaForm({
  slug,
  propertyName,
  referenceCode,
  investor,
  memorandumHref,
  onClose,
}: Props & { memorandumHref: string; onClose: () => void }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(signNdaAction.bind(null, slug), {});

  if (state.status === "success") {
    return (
      <div className="mt-4 space-y-5">
        <Alert tone="success">{state.message}</Alert>
        <div className="flex flex-wrap gap-3">
          <a
            href={memorandumHref}
            download
            onClick={() => setTimeout(() => router.refresh(), 1500)}
            className={buttonClasses("primary", "md")}
          >
            Download Investment Memorandum
          </a>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="mt-4 space-y-5">
      <p className="text-sm text-kf-muted">
        {propertyName} · {referenceCode}
      </p>
      <ul className="space-y-2 bg-kf-stone p-4 text-sm leading-relaxed">
        <li>Keep the memorandum and any further information confidential.</li>
        <li>Use it only to evaluate this investment opportunity.</li>
        <li>Do not contact tenants, occupiers or staff at the property without Knight Frank&apos;s consent.</li>
        <li>Return or destroy the information if asked to.</li>
      </ul>
      <p className="text-xs text-kf-muted">Prototype summary for demonstration; it is not a legal agreement.</p>
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <div>
        <label htmlFor="nda-name" className="block text-sm font-medium">
          Type your full name to sign
        </label>
        <input
          id="nda-name"
          name="signedName"
          autoComplete="name"
          placeholder={investor.name}
          aria-invalid={Boolean(state.fieldErrors?.signedName)}
          aria-describedby={state.fieldErrors?.signedName ? "nda-name-error" : undefined}
          className="mt-2 h-11 w-full border border-kf-line px-3 font-serif text-lg transition-colors focus:border-kf-charcoal"
        />
        {state.fieldErrors?.signedName && (
          <p id="nda-name-error" className="mt-1 text-sm text-kf-red">
            {state.fieldErrors.signedName}
          </p>
        )}
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="agree" className="mt-0.5 h-4 w-4 accent-kf-red" />
        <span>I agree to these terms{investor.company ? ` on behalf of ${investor.company}` : ""}.</span>
      </label>
      {state.fieldErrors?.agree && <p className="-mt-3 text-sm text-kf-red">{state.fieldErrors.agree}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Signing…" : "Sign agreement"}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function EnquiryForm({ slug, propertyName, referenceCode, investor, onClose }: Props & { onClose: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendEnquiryAction.bind(null, slug), {});
  const [method, setMethod] = useState<"email" | "phone">("email");
  const messageRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    messageRef.current?.focus();
  }, []);

  if (state.status === "success") {
    return (
      <div className="mt-4 space-y-5">
        <Alert tone="success">{state.message}</Alert>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    );
  }

  const error = (field: string) =>
    state.fieldErrors?.[field] && <p className="mt-1 text-sm text-kf-red">{state.fieldErrors[field]}</p>;

  return (
    <form action={action} className="mt-4 space-y-5">
      <p className="text-sm text-kf-muted">
        About {propertyName} · {referenceCode}
      </p>
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <div>
        <label htmlFor="enquiry-topic" className="block text-sm font-medium">
          What would you like to do?
        </label>
        <select
          id="enquiry-topic"
          name="topic"
          defaultValue="further_information"
          className="mt-2 h-11 w-full border border-kf-line bg-white px-3 text-[15px] focus:border-kf-charcoal"
        >
          {ENQUIRY_TOPICS.map((t) => (
            <option key={t} value={t}>
              {ENQUIRY_TOPIC_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">How should we contact you?</legend>
        <div className="mt-2 flex gap-6 text-sm">
          {(["email", "phone"] as const).map((m) => (
            <label key={m} className="flex items-center gap-2">
              <input
                type="radio"
                name="contactMethod"
                value={m}
                checked={method === m}
                onChange={() => setMethod(m)}
                className="h-4 w-4 accent-kf-red"
              />
              {m === "email" ? `Email (${investor.email})` : "Phone"}
            </label>
          ))}
        </div>
      </fieldset>
      {method === "phone" && (
        <div>
          <label htmlFor="enquiry-phone" className="block text-sm font-medium">
            Phone number
          </label>
          <input
            id="enquiry-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+971 4 000 0000"
            className="mt-2 h-11 w-full border border-kf-line px-3 text-[15px] focus:border-kf-charcoal"
          />
          {error("phone")}
        </div>
      )}
      <div>
        <label htmlFor="enquiry-message" className="block text-sm font-medium">
          Message
        </label>
        <textarea
          ref={messageRef}
          id="enquiry-message"
          name="message"
          rows={4}
          maxLength={2000}
          placeholder="For example: we are interested at around the asking price and would like the tenancy schedule."
          className="mt-2 w-full border border-kf-line px-3 py-2 text-[15px] focus:border-kf-charcoal"
        />
        {error("message")}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send enquiry"}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
