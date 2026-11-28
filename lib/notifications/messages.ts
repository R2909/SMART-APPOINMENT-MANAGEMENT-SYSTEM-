export function orderReference(appointmentId: string): string {
  return `رقم الطلب: ${appointmentId.slice(0, 8)}`;
}

export const SAFE_TITLE = "تحديث على موعدك";
