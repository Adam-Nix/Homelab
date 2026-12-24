import type { ComponentProps, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import styles from './Button.module.css';
import { Icon, type IconName } from './Icon';

interface Look {
  /** `main` is the one thing to do here. `plain` sits quietly in dense lists. */
  look?: 'main' | 'outline' | 'plain' | 'danger';
  icon?: IconName;
  children: ReactNode;
}

interface ButtonProps extends Look, Omit<ComponentProps<'button'>, 'children' | 'className'> {
  /** Keeps the button in place and focused while its work is under way. */
  busy?: boolean;
  /** Shows only the icon. The text is still read out and shown as a tooltip. */
  iconOnly?: boolean;
}

export function Button({
  look = 'outline',
  icon,
  busy = false,
  iconOnly = false,
  type = 'button',
  onClick,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={styles.button}
      data-look={look}
      data-icon-only={iconOnly || undefined}
      aria-busy={busy || undefined}
      // `disabled` would drop keyboard focus halfway through.
      aria-disabled={busy ? true : rest['aria-disabled']}
      title={iconOnly && typeof children === 'string' ? children : rest.title}
      onClick={(event) => {
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {icon && <Icon name={icon} />}
      <span className={iconOnly ? 'visuallyHidden' : undefined}>{children}</span>
    </button>
  );
}

export function ButtonLink({
  look = 'outline',
  icon,
  children,
  ...rest
}: Look & Omit<LinkProps, 'children' | 'className'>) {
  return (
    <Link {...rest} className={styles.button} data-look={look}>
      {icon && <Icon name={icon} />}
      <span>{children}</span>
    </Link>
  );
}
