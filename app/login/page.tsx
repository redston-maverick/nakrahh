import { HomeScreenHelp } from "@/components/ui/HomeScreenHelp";
import { NailIcon } from "@/components/ui/NailIcon";
import { LoginForm } from "./LoginForm";
import { TryOnBeta } from "./TryOnBeta";
import styles from "./login.module.css";

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <span className={styles.mark}>
            <NailIcon size={44} />
          </span>
          <h1 className={`serif ${styles.title}`}>Nakrahh</h1>
          <p className="eyebrow">Scheduler</p>
        </div>
        <LoginForm />
        <HomeScreenHelp />
        <TryOnBeta />
      </div>
    </main>
  );
}
