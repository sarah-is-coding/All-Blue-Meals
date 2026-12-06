import "@testing-library/jest-dom";

// Pages remember things on the device (the grocery list, the planner's week),
// so each test starts with empty storage. Edge function tests run in Node,
// where there's no window.
afterEach(() => {
  if (typeof window === "undefined") return;
  window.localStorage.clear();
  window.sessionStorage.clear();
});
