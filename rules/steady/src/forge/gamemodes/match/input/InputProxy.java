/*
 * Forge: Play Magic: the Gathering.
 * Copyright (C) 2011  Forge Team
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 * 
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 * 
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */
// Changed for Mana Mob in January 2027: see rules/steady/README.md
package forge.gamemodes.match.input;

import forge.game.card.Card;
import forge.game.card.CardView;
import forge.game.player.Player;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbility;
import forge.gui.FThreads;
import forge.player.PlayerControllerHuman;
import forge.util.ITriggerEvent;

import java.util.ArrayList;
import java.util.ConcurrentModificationException;
import java.util.List;
import java.util.Observable;
import java.util.Observer;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

/**
 * <p>
 * GuiInput class.
 * </p>
 * 
 * @author Forge
 * @version $Id: InputProxy.java 24769 2014-02-09 13:56:04Z Hellfish $
 */
public class InputProxy implements Observer {

    /** The input. */
    private AtomicReference<Input> input = new AtomicReference<>();
    private final PlayerControllerHuman controller;

//    private static final boolean DEBUG_INPUT = true; // false;

    public InputProxy(final PlayerControllerHuman controller0) {
        controller = controller0;
    }

    @Override
    public final void update(final Observable observable, final Object obj) {
        final Input nextInput = controller.getInputQueue().getActualInput(controller);
/*        if(DEBUG_INPUT) 
            System.out.printf("%s ... \t%s on %s, \tstack = %s%n", 
                    FThreads.debugGetStackTraceItem(6, true), nextInput == null ? "null" : nextInput.getClass().getSimpleName(), 
                            game.getPhaseHandler().debugPrintState(), Singletons.getControl().getInputQueue().printInputStack());
*/
        input.set(nextInput);
        if (!(nextInput instanceof InputLockUI)) {
            controller.getGui().setCurrentPlayer(nextInput.getOwner());
        }
        final Runnable showMessage = () -> {
            Input current = getInput();
            controller.getInputQueue().syncPoint();
            //System.out.printf("\t%s > showMessage @ %s/%s during %s%n", FThreads.debugGetCurrThreadId(), nextInput.getClass().getSimpleName(), current.getClass().getSimpleName(), game.getPhaseHandler().debugPrintState());
            for (int attempt = 1; ; attempt++) {
                try {
                    current.showMessageInitial();
                    return;
                } catch (final ConcurrentModificationException e) {
                    // the game moved on while the question was being put together: ask again, unless it has been answered
                    if (attempt == 5) { throw e; }
                    if (getInput() != current) { return; }
                }
            }
        };
        FThreads.invokeInEdtLater(showMessage);
    }
    /**
     * <p>
     * selectButtonOK.
     * </p>
     */
    public final void selectButtonOK() {
        final Input inp = getInput();
        if (inp != null) {
            orAgain(inp, () -> { inp.selectButtonOK(); return null; });
        }
    }

    /**
     * <p>
     * selectButtonCancel.
     * </p>
     */
    public final void selectButtonCancel() {
        final Input inp = getInput();
        if (inp != null) {
            orAgain(inp, () -> { inp.selectButtonCancel(); return null; });
        }
    }

    public final void selectPlayer(final PlayerView playerView, final ITriggerEvent triggerEvent) {
        final Input inp = getInput();
        if (inp != null) {
            final Player player = controller.getGame().getPlayer(playerView);
            if (player != null) {
                orAgain(inp, () -> { inp.selectPlayer(player, triggerEvent); return null; });
            }
        }
    }

    /** A click that fails halfway leaves its question locked, and then nobody can go on. So the question is put again before the failure is passed on. */
    private <T> T orAgain(final Input inp, final Supplier<T> click) {
        try {
            return click.get();
        } catch (final RuntimeException e) {
            if (inp instanceof InputBase && inp == getInput() && !((InputBase) inp).isFinished()) {
                try {
                    ((InputBase) inp).showMessage();
                } catch (final RuntimeException again) {
                    e.addSuppressed(again);
                }
            }
            throw e;
        }
    }

    private Card getCard(final CardView cardView) {
        return controller.getCard(cardView);
    }

    public final String getActivateAction(final CardView cardView) {
        final Input inp = getInput();
        if (inp != null) {
            final Card card = getCard(cardView);
            if (card != null) {
                return inp.getActivateAction(card);
            }
        }
        return null;
    }

    public final boolean selectCard(final CardView cardView, final List<CardView> otherCardViewsToSelect, final ITriggerEvent triggerEvent) {
        final Input inp = getInput();
        if (inp != null) {
            final Card card = getCard(cardView);
            if (card != null) {
                List<Card> otherCardsToSelect = null;
                if (otherCardViewsToSelect != null) {
                    for (CardView cv : otherCardViewsToSelect) {
                        final Card c = getCard(cv);
                        if (c != null) {
                            if (otherCardsToSelect == null) {
                                otherCardsToSelect = new ArrayList<>();
                            }
                            otherCardsToSelect.add(c);
                        }
                    }
                }
                final List<Card> others = otherCardsToSelect;
                return orAgain(inp, () -> inp.selectCard(card, others, triggerEvent));
            }
        }
        return false;
    }

    public final boolean selectAbility(final SpellAbility sa) {
        final Input inp = getInput();
        if (inp != null) {
            if (sa != null) {
                return orAgain(inp, () -> inp.selectAbility(sa));
            }
        }
        return false;
    }

    public final void alphaStrike() {
        final Input inp = getInput();
        if (inp instanceof InputAttack) {
            ((InputAttack) inp).alphaStrike();
        }
    }

    /** {@inheritDoc} */
    @Override
    public final String toString() {
        Input inp = getInput();
        return null == inp ? "(null)" : inp.toString();
    }

    /** @return {@link forge.gui.InputProxy.InputBase} */
    public Input getInput() {
        return input.get();
    }
}
