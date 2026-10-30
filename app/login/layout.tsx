import Image from "next/image";
import styles from "./layout.module.css";

/** Wrap the login page in the shared branding and responsive page shell. */
const LoginLayout = ({ children }: LayoutProps<"/login">) => {
  return (
    <div className={styles.layout}>
      <div className={styles.photo} aria-hidden="true">
        <Image
          src="/images/auth/tournament.jpg"
          alt=""
          fill
          sizes="(min-width: 1024px) 60vw, 100vw"
          loading="eager"
          fetchPriority="high"
          className={styles.image}
        />
      </div>
      <div className={styles.panel}>
        <main className={styles.main}>
          <section className={styles.card} aria-label="RingReady account">
            <Image
              src="/images/auth/ring-ready.svg"
              alt="RingReady"
              width={240}
              height={79.2001}
              loading="eager"
              className={styles.logo}
            />
            {children}
          </section>
        </main>
        <footer className={styles.footer}>
          <p>World Yoshukai Karate Kobudo Organization</p>
          <p>For tournament administrators and scorekeepers</p>
        </footer>
      </div>
    </div>
  );
};

export default LoginLayout;
