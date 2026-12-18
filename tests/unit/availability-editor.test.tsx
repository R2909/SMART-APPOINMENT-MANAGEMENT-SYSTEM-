import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, updateAvailabilityAction, toastSuccess } = vi.hoisted(() => ({
  refresh: vi.fn(),
  updateAvailabilityAction: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => "/doctor/schedule",
}));

vi.mock("@/app/_actions/doctor", () => ({
  updateAvailabilityAction: (input: unknown) => updateAvailabilityAction(input),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: vi.fn() },
}));

import { AvailabilityEditor } from "@/components/doctor/availability-editor";

// Radix primitives (Checkbox/Dialog) expect browser APIs that jsdom lacks.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal("ResizeObserver", ResizeObserverStub);
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = vi.fn(() => false);
}
if (!Element.prototype.releasePointerCapture) {
  Element.prototype.releasePointerCapture = vi.fn();
}

const RULES = [
  {
    weekday: 0,
    startTime: "09:00",
    endTime: "17:00",
    slotMinutes: 30,
    bufferMinutes: 10,
  },
];

// Issue #41: under a CPU-starved full verify run, userEvent's default
// timer-based inter-event delay and Testing Library's 1s async-query default
// delayed Radix dialog interactions past the 5s test timeout. `delay: null`
// removes the artificial timers between events; the explicit async timeouts
// only give slow CI more room and do not change what is asserted.
const UI_TIMEOUT = 5_000;
const DIALOG_TEST_TIMEOUT = 20_000;

function setupUser() {
  return userEvent.setup({ delay: null });
}

function renderEditor() {
  return render(
    <AvailabilityEditor
      initialRules={RULES}
      initialExceptions={[]}
      upcomingCount={2}
      today="2026-12-12"
    />,
  );
}

function submit(container: HTMLElement) {
  const form = container.querySelector("form");
  expect(form).not.toBeNull();
  fireEvent.submit(form!);
}

describe("AvailabilityEditor", () => {
  beforeEach(() => {
    refresh.mockReset();
    updateAvailabilityAction.mockReset();
    toastSuccess.mockReset();
  });

  it("prefills the stored week and disables save until the draft changes", () => {
    renderEditor();
    expect(
      (document.getElementById("rules.0-start") as HTMLInputElement).value,
    ).toBe("09:00");
    expect(
      (document.getElementById("rules.0-end") as HTMLInputElement).value,
    ).toBe("17:00");
    expect(
      screen.getByLabelText("العمل يوم الأحد"),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByLabelText("العمل يوم الاثنين"),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("button", { name: /حفظ أوقات العمل/ }),
    ).toBeDisabled();
  });

  it(
    "requires an explicit confirmation before calling the action",
    async () => {
      const user = setupUser();
      updateAvailabilityAction.mockResolvedValue({
        ok: true,
        data: { doctorId: "d1", rules: RULES, exceptions: [] },
      });
      const { container } = renderEditor();

      await user.click(screen.getByLabelText("العمل يوم الاثنين"));
      submit(container);

      expect(
        await screen.findByText("تأكيد استبدال أوقات العمل", undefined, {
          timeout: UI_TIMEOUT,
        }),
      ).toBeInTheDocument();
      expect(updateAvailabilityAction).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: /تأكيد الاستبدال/ }));

      await waitFor(
        () => expect(updateAvailabilityAction).toHaveBeenCalledTimes(1),
        { timeout: UI_TIMEOUT },
      );
      const payload = updateAvailabilityAction.mock.calls[0][0] as {
        rules: { weekday: number }[];
      };
      expect(payload.rules.map((rule) => rule.weekday)).toEqual([0, 1]);
      await waitFor(() => expect(toastSuccess).toHaveBeenCalled(), {
        timeout: UI_TIMEOUT,
      });
      expect(refresh).toHaveBeenCalled();
    },
    DIALOG_TEST_TIMEOUT,
  );

  it("blocks an invalid time range before the confirmation step", async () => {
    const { container } = renderEditor();

    fireEvent.change(document.getElementById("rules.0-end")!, {
      target: { value: "08:00" },
    });
    submit(container);

    expect(
      await screen.findByText("وقت النهاية يجب أن يأتي بعد البداية.", undefined, {
        timeout: UI_TIMEOUT,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("تأكيد استبدال أوقات العمل"),
    ).not.toBeInTheDocument();
    expect(updateAvailabilityAction).not.toHaveBeenCalled();
    // The dialog stays closed, so the confirm button is not reachable.
    expect(
      screen.queryByRole("button", { name: /تأكيد الاستبدال/ }),
    ).not.toBeInTheDocument();
  });

  it(
    "surfaces a server field error on the row that caused it",
    async () => {
      const user = setupUser();
      updateAvailabilityAction.mockResolvedValue({
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message: "راجع قواعد التوفر.",
          fieldErrors: { "rules.1.startTime": "استخدم صيغة الوقت HH:mm." },
        },
      });
      const { container } = renderEditor();

      await user.click(screen.getByLabelText("العمل يوم الاثنين"));
      submit(container);
      await user.click(screen.getByRole("button", { name: /تأكيد الاستبدال/ }));

      await waitFor(
        () =>
          expect(screen.getByText("لم يتم حفظ أوقات العمل")).toBeInTheDocument(),
        { timeout: UI_TIMEOUT },
      );
      await waitFor(
        () =>
          expect(
            screen.getAllByText("استخدم صيغة الوقت HH:mm.").length,
          ).toBeGreaterThan(0),
        { timeout: UI_TIMEOUT },
      );
      expect(refresh).not.toHaveBeenCalled();
    },
    DIALOG_TEST_TIMEOUT,
  );
});
