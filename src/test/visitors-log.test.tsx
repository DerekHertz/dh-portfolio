// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { VisitorsLog } from "../scenes/VisitorsLog";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const entry = {
  id: "one",
  name: "Kit",
  from: "SF",
  stamp: "Paw",
  note: "Hi, Momo!",
};
const live = () => Response.json({ live: true, entries: [entry] });
function sign(note = "Nice desk!") {
  const trigger = screen.getByRole("button", { name: "Sign the log" });
  fireEvent.click(trigger);
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Alex" },
  });
  fireEvent.change(screen.getByLabelText("Note"), {
    target: { value: note },
  });
  return trigger;
}

it("opens an empty notebook without sample signatures", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ live: true, entries: [] })),
  );
  await act(async () => {
    render(<VisitorsLog />);
  });
  expect(screen.queryByText(/Jo · Berkeley|Ari · Oakland/)).toBeNull();
  expect(screen.getByText("Nº 00")).toBeVisible();
  expect(
    screen.getByText("First page is open. Leave a note on Derek’s desk."),
  ).toBeVisible();
});

it("publishes immediately, scrolls to the newest note and restores focus", async () => {
  const saved = {
    id: "two",
    name: "Alex",
    from: "",
    stamp: "Paw",
    note: "Nice desk!",
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(live())
    .mockResolvedValueOnce(Response.json({ entry: saved }, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  render(<VisitorsLog />);
  expect(await screen.findByText(entry.note)).toBeVisible();
  expect(fetch.mock.calls[0][0]).toBe("/api/visitors");
  expect(screen.getByText("Nº 01")).toBeVisible();
  const paper = screen.getByRole("group", { name: "Guest notes" });
  paper.scrollTop = 100;
  const trigger = sign();
  const publish = screen.getByRole("button", { name: "Publish note" });
  publish.focus();
  fireEvent.click(publish);
  expect(await screen.findByText("Nº 02")).toBeVisible();
  const [url, options] = fetch.mock.calls[1];
  expect(url).toBe("/api/visitors");
  expect(options.method).toBe("POST");
  expect(JSON.parse(options.body)).toEqual({
    name: "Alex",
    from: "",
    stamp: "Paw",
    note: "Nice desk!",
  });
  expect(screen.getAllByRole("article")[0]).toHaveTextContent(saved.note);
  expect(screen.queryByText("Pending approval")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(paper.scrollTop).toBe(0);
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(localStorage.length).toBe(0);
});

it("shows separate words after publishing a multiline note through the Worker", async () => {
  const { default: worker } = await vi.importActual<{
    default: { fetch(request: Request, env: object): Promise<Response> };
  }>("../../worker/index.js");
  const DB = { prepare: () => ({ bind: () => ({ run: async () => {} }) }) };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(live())
      .mockImplementation((url, init) =>
        worker.fetch(new Request(new URL(url, location.href), init), { DB }),
      ),
  );
  render(<VisitorsLog />);
  await screen.findByText(entry.note);
  sign("Hello\nDerek");
  fireEvent.click(screen.getByText("Publish note"));
  await screen.findByText("Nº 02");
  expect(screen.getAllByRole("article")[0]).toHaveTextContent("Hello Derek");
});

it("sends the widget response and refreshes verification after rejection", async () => {
  vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "dummy");
  const widget = {
    render: vi.fn((target: HTMLElement) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = "cf-turnstile-response";
      input.value = "test";
      target.append(input);
      return "widget";
    }),
    remove: vi.fn(),
  };
  vi.stubGlobal("turnstile", widget);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(live())
    .mockResolvedValueOnce(
      Response.json({ error: "Verify again." }, { status: 403 }),
    );
  vi.stubGlobal("fetch", fetch);
  render(<VisitorsLog />);
  await screen.findByText(entry.note);
  sign();
  expect(widget.render).toHaveBeenCalledWith(
    expect.any(HTMLElement),
    expect.objectContaining({ action: "visitors_sign", sitekey: "dummy" }),
  );
  fireEvent.click(screen.getByText("Publish note"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Verify again.");
  expect(JSON.parse(fetch.mock.calls[1][1].body).turnstileToken).toBe("test");
  await waitFor(() => {
    expect(widget.remove).toHaveBeenCalledWith("widget");
    expect(widget.render).toHaveBeenCalledTimes(2);
  });
});

it("keeps a failed live submission in the dialog for retry", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(live())
      .mockResolvedValueOnce(
        Response.json({ error: "Try again soon." }, { status: 429 }),
      ),
  );
  render(<VisitorsLog />);
  await screen.findByText(entry.note);
  sign();
  fireEvent.click(screen.getByText("Publish note"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Try again soon.");
  expect(screen.getByLabelText("Note")).toHaveValue("Nice desk!");
  expect(screen.getByLabelText("Name")).toHaveValue("Alex");
  expect(screen.getByText("Publish note")).toBeEnabled();
});

it("polls every 15 visible seconds, aborts on hide and refreshes on return", async () => {
  vi.useFakeTimers();
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("visible");
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(live())
    .mockImplementation(() => new Promise(() => {}));
  vi.stubGlobal("fetch", fetch);
  await act(async () => {
    render(<VisitorsLog />);
  });
  await vi.advanceTimersByTimeAsync(14999);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetch).toHaveBeenCalledTimes(2);
  visibility.mockReturnValue("hidden");
  fireEvent(document, new Event("visibilitychange"));
  expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(30000);
  expect(fetch).toHaveBeenCalledTimes(2);
  visibility.mockReturnValue("visible");
  fireEvent(document, new Event("visibilitychange"));
  expect(fetch).toHaveBeenCalledTimes(3);
  cleanup();
  expect(fetch.mock.calls[2][1].signal.aborted).toBe(true);
});

it("never changes an open private preview into a public submission on tab return", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(live());
  vi.stubGlobal("fetch", fetch);
  await act(async () => {
    render(<VisitorsLog />);
  });
  sign();
  await act(async () => {
    fireEvent(document, new Event("visibilitychange"));
  });
  expect(screen.getByText("Save preview")).toBeEnabled();
});

it.each([404, 503, 0])(
  "keeps removable local previews when unavailable (%i)",
  async (status) => {
    const fetch = vi.fn(async () => {
      if (!status) throw new Error("offline");
      return new Response(null, { status });
    });
    vi.stubGlobal("fetch", fetch);
    await act(async () => {
      render(<VisitorsLog />);
    });
    sign();
    fireEvent.click(screen.getByText("Save preview"));
    expect(screen.getByText("Pending approval")).toBeVisible();
    expect(screen.getByText("Nice desk!")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Remove note from Alex" }),
    );
    expect(screen.getByText("Nº 00")).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
