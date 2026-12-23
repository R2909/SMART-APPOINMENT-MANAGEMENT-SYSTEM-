import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, updateDoctorProfileAction, toastSuccess, toastError } =
  vi.hoisted(() => ({
    refresh: vi.fn(),
    updateDoctorProfileAction: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
  }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

vi.mock("@/app/_actions/doctor", () => ({
  updateDoctorProfileAction: (input: unknown) =>
    updateDoctorProfileAction(input),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import { ProfileEditor } from "@/components/doctor/profile-editor";

const INITIAL = {
  name: "د. سارة العتيبي",
  title: "استشارية الطب النفسي",
  bio: "نبذة حالية.",
  phone: "",
  languages: ["العربية"],
  sessionTypes: ["in_person"] as ("in_person" | "online")[],
};

beforeEach(() => {
  updateDoctorProfileAction.mockReset();
  refresh.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe("ProfileEditor (D8)", () => {
  it("disables save until a field changes and resets on discard", () => {
    render(<ProfileEditor initialProfile={INITIAL} />);

    const save = screen.getByRole("button", { name: /حفظ التغييرات/ });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText("الاسم الكامل"), {
      target: { value: "د. سارة المحدثة" },
    });
    expect(save).not.toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /إلغاء التغييرات/ }));
    expect(
      (screen.getByLabelText("الاسم الكامل") as HTMLInputElement).value,
    ).toBe("د. سارة العتيبي");
    expect(
      screen.getByRole("button", { name: /حفظ التغييرات/ }),
    ).toBeDisabled();
  });

  it("submits the changed profile and refreshes on success", async () => {
    updateDoctorProfileAction.mockResolvedValue({
      ok: true,
      data: {
        doctor: { ...INITIAL, name: "د. سارة المحدثة" },
        phone: "0551234567",
      },
    });

    render(<ProfileEditor initialProfile={INITIAL} />);
    fireEvent.change(screen.getByLabelText("الاسم الكامل"), {
      target: { value: "د. سارة المحدثة" },
    });
    fireEvent.change(screen.getByLabelText("رقم الجوال"), {
      target: { value: "0551234567" },
    });
    fireEvent.click(screen.getByLabelText("عن بعد"));
    fireEvent.click(screen.getByRole("button", { name: /حفظ التغييرات/ }));

    await waitFor(() => {
      expect(updateDoctorProfileAction).toHaveBeenCalledTimes(1);
    });
    expect(updateDoctorProfileAction.mock.calls[0][0]).toMatchObject({
      name: "د. سارة المحدثة",
      phone: "0551234567",
      languages: ["العربية"],
      sessionTypes: ["in_person", "online"],
    });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(refresh).toHaveBeenCalled();
  });

  it("shows field errors returned by the action", async () => {
    updateDoctorProfileAction.mockResolvedValue({
      ok: false,
      error: {
        code: "INVALID_INPUT",
        message: "راجع الحقول المطلوبة.",
        fieldErrors: { phone: "أدخل رقم جوال سعودي صالح (05xxxxxxxx)." },
      },
    });

    render(<ProfileEditor initialProfile={INITIAL} />);
    fireEvent.change(screen.getByLabelText("رقم الجوال"), {
      target: { value: "123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /حفظ التغييرات/ }));

    expect(
      await screen.findByText("أدخل رقم جوال سعودي صالح (05xxxxxxxx)."),
    ).toBeInTheDocument();
    expect(toastError).toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
