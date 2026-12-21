// The app's silence for the lock of sleep (spec „Pomocnik”, T301, T318): the helper counts ticks every 1 s without a state
// from the app, and 30 in a row release everything. A gap over 5 s between two ticks (the computer asleep, a frozen
// clock) starts the count again: GetTickCount64 runs on through sleep, so a count by the clock alone would release the
// lock at the first tick after a wake, with the app alive. The self-test (`silenceWrong`) runs the rules on a made-up clock.
using System.Collections.Generic;

namespace RegulatedDay
{
    public class AppSilence
    {
        /// <summary>Ticks in a row without a state from the app that release the lock of sleep.</summary>
        public const int Ticks = 30;
        /// <summary>A longer gap between two ticks is time asleep: the count starts again.</summary>
        const ulong GapMs = 5000;
        int count;
        ulong last;

        /// <summary>`now`: GetTickCount64 at the start.</summary>
        public AppSilence(ulong now)
        {
            last = now;
        }

        /// <summary>A state from the app: the count starts again.</summary>
        public void Heard()
        {
            count = 0;
        }

        /// <summary>One tick (every 1 s) at `now` (GetTickCount64); true = 30 ticks in a row without a state from the app.</summary>
        public bool Tick(ulong now)
        {
            ulong gap = now - last;
            last = now;
            if (gap > GapMs) count = 0;
            else if (count < Ticks) count++;
            return count >= Ticks;
        }

        /// <summary>The rules on a made-up clock; each case answering otherwise is named (an empty list – all hold).</summary>
        public static List<object> Wrong()
        {
            List<object> wrong = new List<object>();
            ulong t = 1000000;
            AppSilence s = new AppSilence(t);
            int at = Silent(s, ref t, 1000, 40);
            if (at != Ticks) wrong.Add("cisza: zwolnienie po " + at + " tyknięciach zamiast " + Ticks);

            t = 1000000;
            s = new AppSilence(t);
            Silent(s, ref t, 1000, 20);
            s.Heard();
            at = Silent(s, ref t, 1000, 40);
            if (at != Ticks) wrong.Add("stan od aplikacji: po nim zwolnienie po " + at + " tyknięciach zamiast " + Ticks);

            // 20 ticks, the lid closed for 2 h, the wake: the first tick after it never releases – the count starts again.
            t = 1000000;
            s = new AppSilence(t);
            Silent(s, ref t, 1000, 20);
            t += 2UL * 60 * 60 * 1000;
            if (s.Tick(t)) wrong.Add("wybudzenie: zwolnione przy pierwszym tyknięciu po uśpieniu");
            at = Silent(s, ref t, 1000, 40);
            if (at != Ticks) wrong.Add("wybudzenie: zwolnienie po " + at + " tyknięciach od wybudzenia zamiast " + Ticks);

            // A gap of exactly 5 s still counts (as in AwakeClock); 5.001 s does not.
            t = 1000000;
            s = new AppSilence(t);
            at = Silent(s, ref t, 5000, 40);
            if (at != Ticks) wrong.Add("przerwa 5 s: zwolnienie po " + at + " tyknięciach zamiast " + Ticks);
            t = 1000000;
            s = new AppSilence(t);
            at = Silent(s, ref t, 5001, 40);
            if (at != 0) wrong.Add("przerwy ponad 5 s: zwolnione po " + at + " tyknięciach");
            return wrong;
        }

        /// <summary>Up to `ticks` ticks `step` ms apart; the tick that first answers „silent” (1-based), 0 = none did.</summary>
        static int Silent(AppSilence s, ref ulong t, ulong step, int ticks)
        {
            for (int i = 1; i <= ticks; i++)
            {
                t += step;
                if (s.Tick(t)) return i;
            }
            return 0;
        }
    }
}
