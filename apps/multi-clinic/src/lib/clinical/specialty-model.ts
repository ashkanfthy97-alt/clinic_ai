export const specialtyNames = ["غربالگری", "فیزیوتراپی", "داخلی"] as const;
export type SpecialtyName = typeof specialtyNames[number];
export type SpecialtyField = { key: string; label: string; type?: "text" | "textarea" | "date" | "number" | "select"; required?: boolean; minimum?: number; maximum?: number; options?: Array<{value:string;label:string}> };
export const specialtyFields: Record<SpecialtyName, SpecialtyField[]> = {
 "غربالگری": [
  {key:"screeningType",label:"نوع غربالگری",required:true},
  {key:"findings",label:"نتایج و یافته‌ها",type:"textarea",required:true},
  {key:"result",label:"نتیجه بررسی",type:"select",required:true,options:[{value:"normal",label:"در محدوده ثبت‌شده"},{value:"followup",label:"نیازمند پیگیری"},{value:"referral",label:"ارجاع برای بررسی"}]},
  {key:"followupAction",label:"اقدام و ارجاع بعدی",type:"textarea"},
  {key:"followupDate",label:"تاریخ پیگیری",type:"date"},
  {key:"followupStatus",label:"وضعیت پیگیری",type:"select",options:[{value:"pending",label:"در انتظار"},{value:"contacted",label:"تماس انجام شده"},{value:"completed",label:"پیگیری تکمیل شده"}]}
 ],
 "فیزیوتراپی": [
  {key:"sessionNumber",label:"شماره جلسه",type:"number",minimum:1,maximum:200,required:true},
  {key:"goal",label:"هدف توان‌بخشی",type:"textarea",required:true},
  {key:"painScore",label:"شدت درد ثبت‌شده (۰ تا ۱۰)",type:"number",minimum:0,maximum:10},
  {key:"exercises",label:"تمرین‌ها و اقدام‌های جلسه",type:"textarea",required:true},
  {key:"progress",label:"پیشرفت و تحمل تمرین",type:"textarea",required:true},
  {key:"homePlan",label:"برنامه تمرین منزل",type:"textarea"},
  {key:"followupDate",label:"تاریخ جلسه بعد",type:"date"}
 ],
 "داخلی": [
  {key:"complaint",label:"شرح مراجعه و علائم",type:"textarea",required:true},
  {key:"observations",label:"معاینه و یافته‌های پزشک",type:"textarea",required:true},
  {key:"medicationHistory",label:"سوابق دارویی اعلام‌شده",type:"textarea"},
  {key:"history",label:"سوابق بیماری و حساسیت",type:"textarea"},
  {key:"plan",label:"برنامه مراقبت و پیگیری پزشک",type:"textarea",required:true},
  {key:"followupDate",label:"تاریخ ویزیت بعد",type:"date"}
 ]
};
export function isSupportedSpecialty(value: unknown): value is SpecialtyName { return specialtyNames.includes(value as SpecialtyName); }
const header = (specialty: SpecialtyName) => `پرونده تخصصی: ${specialty}`;
export function validateSpecialtyValues(specialty: SpecialtyName, input: unknown): Record<string,string> {
 if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid specialty record");
 const source=input as Record<string,unknown>, result:Record<string,string>={};
 for (const field of specialtyFields[specialty]) {
  const raw=source[field.key];
  if (raw === undefined || raw === "") { if(field.required)throw new Error("Missing specialty field");continue; }
  if(typeof raw!=="string"||raw.length>1500)throw new Error("Invalid specialty field");
  const value=raw.trim().replace(/[\r\n]+/g,"؛ ");
  if(!value){if(field.required)throw new Error("Missing specialty field");continue;}
  if(field.type==="number" && (!/^\d+$/.test(value)||Number(value)<field.minimum!||Number(value)>field.maximum!))throw new Error("Invalid specialty number");
  if(field.type==="date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw new Error("Invalid specialty date");
  if(field.type==="select" && !field.options?.some(x=>x.value===value))throw new Error("Invalid specialty choice");
  result[field.key]=value;
 }
 return result;
}
export function formatSpecialtyRecord(specialty: SpecialtyName, values:Record<string,string>):string {
 return [header(specialty),...specialtyFields[specialty].filter(field=>values[field.key]).map(field=>`${field.label}: ${field.options?.find(x=>x.value===values[field.key])?.label ?? values[field.key]}`)].join("\n");
}
export function parseSpecialtyRecord(specialty: SpecialtyName, body:string):Record<string,string>|null {
 const lines=body.split("\n");if(lines[0]!==header(specialty))return null;
 const values:Record<string,string>={};
 for(const field of specialtyFields[specialty]){const prefix=field.label+": ",line=lines.find(x=>x.startsWith(prefix));if(line){const raw=line.slice(prefix.length);values[field.key]=field.options?.find(x=>x.label===raw)?.value??raw;}}
 try{return validateSpecialtyValues(specialty,values);}catch{return null;}
}
