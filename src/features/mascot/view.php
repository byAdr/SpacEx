<aside class="mascot" data-mascot aria-label="Compagnon de mission">
    <div class="mascot-controls">
        <button class="mascot-toggle" type="button" data-mascot-toggle aria-label="Compagnon de mission" aria-controls="mascot-panel" aria-expanded="false">
            <img src="<?= $escape($base . '/media/mascot/robot-bonjour.webp') ?>" width="384" height="259" alt="" loading="lazy">
        </button>
    </div>
    <div class="mascot-bubble" id="mascot-panel" data-mascot-panel hidden>
        <div class="mascot-heading">
            <p>Compagnon</p>
            <div class="mascot-heading__actions">
                <details class="mascot-settings">
                    <summary aria-label="Réglages du compagnon"><span aria-hidden="true">&#9881;</span></summary>
                    <div class="mascot-preferences">
                        <label>
                            Fréquence
                            <select data-mascot-frequency>
                                <option value="discreet">Discrète</option>
                                <option value="balanced" selected>Équilibrée</option>
                                <option value="chatty">Bavarde</option>
                            </select>
                        </label>
                        <label><input type="checkbox" data-mascot-mute> Silence</label>
                    </div>
                </details>
                <button type="button" data-mascot-reduce aria-label="Réduire le compagnon">Réduire</button>
            </div>
        </div>
        <p class="mascot-message" data-mascot-text></p>
        <button class="mascot-action" type="button" data-mascot-action hidden></button>
    </div>
    <span class="visually-hidden" role="status" data-mascot-announcement></span>
</aside>