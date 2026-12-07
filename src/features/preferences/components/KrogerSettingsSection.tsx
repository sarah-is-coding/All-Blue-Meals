import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import KrogerAccount from "../../kroger/components/KrogerAccount";
import KrogerStorePicker from "../../kroger/components/KrogerStorePicker";
import type { KrogerFulfillment, KrogerSettings } from "../../../lib/preferences/types";
import { SAVE_KROGER_ERROR } from "../constants";
import { useSaveKrogerSettings } from "../queries";

type Props = {
  kroger: KrogerSettings;
};

const FULFILLMENT_OPTIONS: ReadonlyArray<{ value: KrogerFulfillment; label: string }> = [
  { value: "pickup", label: "Pickup" },
  { value: "delivery", label: "Delivery" },
];

/**
 * Shopping at Kroger: the user's store and pickup or delivery. Each change
 * saves straight away (it isn't part of the page's Save button), so it sits
 * outside the preferences form. `id="kroger"` lets other pages link here.
 */
export default function KrogerSettingsSection({ kroger }: Props) {
  const save = useSaveKrogerSettings();
  // Arriving from a link to /preferences#kroger (the grocery page's tip):
  // the router doesn't scroll to the anchor, so do it once on arrival.
  const { hash } = useLocation();
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (hash === "#kroger") sectionRef.current?.scrollIntoView({ block: "start" });
  }, [hash]);
  const [changingStore, setChangingStore] = useState(false);
  const showPicker = kroger.store === null || changingStore;

  const saveSettings = (next: KrogerSettings) =>
    save.mutate(next, { onSuccess: () => setChangingStore(false) });

  return (
    <section
      id="kroger"
      ref={sectionRef}
      className="workspace-card preferences-card"
      aria-labelledby="preferences-kroger"
    >
      <div className="preferences-section">
        <h2 id="preferences-kroger">Kroger</h2>
        <p className="preferences-field__hint">
          Match your grocery list to products at your Kroger-family store (Kroger, Ralphs, Fred Meyer, King Soopers,
          and others), see prices, and send it to your Kroger cart.
        </p>

        {kroger.store ? (
          <div className="kroger-settings__store">
            <p className="kroger-settings__store-name">
              <span className="kroger-settings__store-label">Your store</span>
              {kroger.store.name}
            </p>
            <div className="kroger-settings__store-actions">
              <button
                type="button"
                className="btn btn--ghost btn--small"
                aria-expanded={changingStore}
                onClick={() => setChangingStore((open) => !open)}
              >
                {changingStore ? "Keep this store" : "Change store"}
              </button>
              <button
                type="button"
                className="btn btn--danger-ghost btn--small"
                disabled={save.isPending}
                onClick={() => saveSettings({ ...kroger, store: null })}
              >
                Remove store
              </button>
            </div>
          </div>
        ) : null}

        {showPicker ? (
          <KrogerStorePicker
            choosing={save.isPending}
            onChoose={(store) =>
              saveSettings({ ...kroger, store: { locationId: store.locationId, name: store.name } })
            }
          />
        ) : null}

        {kroger.store ? (
          <fieldset className="preferences-field">
            <legend className="preferences-field__legend">How you get your groceries</legend>
            <div className="preferences-field__options">
              {FULFILLMENT_OPTIONS.map((option) => (
                <label key={option.value} className="preferences-option">
                  <input
                    type="radio"
                    name="kroger-fulfillment"
                    value={option.value}
                    checked={kroger.fulfillment === option.value}
                    disabled={save.isPending}
                    onChange={() => saveSettings({ ...kroger, fulfillment: option.value })}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {kroger.store ? <KrogerAccount returnTo="/preferences" /> : null}

        {save.isSuccess && !save.isPending ? (
          <p className="message kroger-settings__saved" role="status">
            Kroger settings saved.
          </p>
        ) : null}
        {save.isError ? (
          <p className="error" role="alert">
            {save.error.message || SAVE_KROGER_ERROR}
          </p>
        ) : null}
      </div>
    </section>
  );
}
