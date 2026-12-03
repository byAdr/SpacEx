<section class="exploration" data-exploration>
    <header class="flight-heading">
        <p>Mission Namib</p>
        <h1>Vue depuis lâ€™ISS</h1>
    </header>

    <section class="carousel" aria-label="Destinations vues depuis lâ€™ISS" aria-roledescription="carrousel">
        <div class="porthole">
            <div class="porthole-glass" data-viewport aria-hidden="true">
                <div class="orbit-trails"><i></i><i></i><i></i><i></i></div>
            </div>
            <div class="observation-status" data-status-panel>
                <p data-status role="status">Chargement de la vue spatialeâ€¦</p>
                <button class="retry" type="button" data-retry hidden>RÃ©essayer</button>
            </div>
        </div>

        <div class="flight-controls">
            <button class="flight-arrow" type="button" data-direction="-1" aria-label="Destination prÃ©cÃ©dente" aria-keyshortcuts="ArrowLeft" disabled></button>
            <div class="destination" aria-live="polite" aria-atomic="true">
                <p data-location>DÃ©sert du Namib</p>
                <h2 data-destination>Terre</h2>
            </div>
            <button class="flight-arrow" type="button" data-direction="1" aria-label="Destination suivante" aria-keyshortcuts="ArrowRight" disabled></button>
        </div>
    </section>

    <footer class="flight-credit">
        <span>representation hors echelle</span>
    </footer>
</section>
