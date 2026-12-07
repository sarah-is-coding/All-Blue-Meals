import { useId, useState } from "react";
import { useKrogerStoreSearch } from "../queries";
import type { KrogerStoreOption } from "../types";

type Props = {
  onChoose: (store: KrogerStoreOption) => void;
  /** While a choice is being saved: the Choose buttons are disabled. */
  choosing?: boolean;
};

/** Find Kroger-family stores by ZIP code and choose one. */
export default function KrogerStorePicker({ onChoose, choosing = false }: Props) {
  const inputId = useId();
  const [zipInput, setZipInput] = useState("");
  const [searchedZip, setSearchedZip] = useState<string | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);
  const search = useKrogerStoreSearch(searchedZip);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const zip = zipInput.trim();
    if (!/^\d{5}$/.test(zip)) {
      setZipError("Enter a 5-digit ZIP code.");
      return;
    }
    setZipError(null);
    setSearchedZip(zip);
  };

  return (
    <div className="kroger-store-picker">
      <form className="kroger-store-picker__search" onSubmit={handleSubmit} noValidate>
        <label htmlFor={inputId} className="kroger-store-picker__label">
          ZIP code
        </label>
        <div className="kroger-store-picker__row">
          <input
            id={inputId}
            className="kroger-store-picker__input"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            value={zipInput}
            aria-invalid={zipError !== null}
            onChange={(event) => setZipInput(event.target.value)}
          />
          <button type="submit" className="btn btn--primary" disabled={search.searching}>
            {search.searching ? "Searching…" : "Find stores"}
          </button>
        </div>
      </form>

      {zipError ? (
        <p className="error" role="alert">
          {zipError}
        </p>
      ) : null}
      {search.error ? (
        <p className="error" role="alert">
          {search.error}
        </p>
      ) : null}

      {search.stores && search.stores.length === 0 ? (
        <p className="kroger-store-picker__empty">
          No Kroger-family stores within 25 miles of {searchedZip}. Try a nearby ZIP code.
        </p>
      ) : null}

      {search.stores && search.stores.length > 0 ? (
        <ul className="kroger-store-picker__results" aria-label="Stores near you">
          {search.stores.map((store) => (
            <li key={store.locationId} className="kroger-store-picker__store">
              <div className="kroger-store-picker__store-text">
                <span className="kroger-store-picker__store-name">{store.name}</span>
                {store.address ? <span className="kroger-store-picker__store-address">{store.address}</span> : null}
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                aria-label={`Choose ${store.name}`}
                disabled={choosing}
                onClick={() => onChoose(store)}
              >
                Choose
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
