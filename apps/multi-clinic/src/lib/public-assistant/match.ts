export type PublicAppointmentOption = { clinicName: string; slug: string; branchName: string; branchId: string; practitionerName: string; practitionerId: string; serviceName: string; serviceId: string };
export function normalizeAppointmentQuery(value: string) {
  return value.normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim().toLocaleLowerCase('fa');
}
export function matchAppointmentOptions(options: PublicAppointmentOption[], query: string) {
  const normalized = normalizeAppointmentQuery(query);
  if (!normalized) return options;
  const words = normalized.split(' ').filter(word => !['وقت','نوبت','برای','دکتر','پزشک','میخواهم','می‌خواهم','خالی','مطب','کلینیک'].includes(word));
  return options.filter(option => words.every(word => normalizeAppointmentQuery(`${option.clinicName} ${option.practitionerName} ${option.serviceName} ${option.branchName}`).includes(word)));
}
