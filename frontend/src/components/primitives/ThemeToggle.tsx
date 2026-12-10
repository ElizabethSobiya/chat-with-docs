import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { IconButton } from './IconButton';
import type { ThemeChoice } from '@/store/ui';
import { useUiStore } from '@/store/ui';
import { cn } from '@/lib/utils/cn';

const icons: Record<ThemeChoice, typeof Sun> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

const choices: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const Active = icons[theme];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton label="Appearance" className={className}>
          <Active size={16} aria-hidden />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-36 rounded-md border border-border bg-panel p-1 shadow-popover animate-fade-in"
        >
          {choices.map(({ value, label }) => {
            const Icon = icons[value];
            return (
              <DropdownMenu.Item
                key={value}
                onSelect={() => setTheme(value)}
                className={cn(
                  'flex cursor-default items-center gap-2 rounded px-2 py-1.5 text-base text-ink',
                  'outline-none data-[highlighted]:bg-panel-subtle',
                )}
              >
                <Icon size={16} aria-hidden className="text-secondary" />
                <span className="flex-1">{label}</span>
                {theme === value && <Check size={14} aria-hidden className="text-accent" />}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
