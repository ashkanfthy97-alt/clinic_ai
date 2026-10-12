import Link from "next/link";
export default function AccessDeniedPage() {
  return <section className="wrap page-section narrow"><h1>این بخش در دسترس شما نیست</h1><p>عضویت یا نقش معتبر برای این بخش لازم است. اگر دعوت دارید، آن را با ایمیل منطبق بپذیرید.</p><Link className="button" href="/workspace">بازگشت به فضای همکاری</Link></section>;
}
