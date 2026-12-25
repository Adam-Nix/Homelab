import type { ReactNode, Ref } from 'react';
import styles from './Beside.module.css';

interface BesideProps {
  children: ReactNode;
  id?: string;
  className?: string;
  boxRef?: Ref<HTMLDivElement>;
}

/** Room beside a rack, in which the details of an open app stay in view while the page scrolls. */
export function Beside({ children, id, className = '', boxRef }: BesideProps) {
  return (
    <div className={`${styles.room} ${className}`} id={id}>
      <div className={styles.box} ref={boxRef}>
        {children}
      </div>
    </div>
  );
}
