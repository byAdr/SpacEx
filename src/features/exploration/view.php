<section class="exploration" data-exploration>
    <header class="flight-heading">
        <p>Mission Namib</p>
        <h1>Vue depuis l’ISS</h1>
    </header>

    <section class="carousel" aria-label="Destinations vues depuis l’ISS" aria-roledescription="carrousel">
        <div class="porthole">
            <div class="porthole-glass" data-viewport aria-hidden="true">
                <div class="orbit-trails"><i></i><i></i><i></i><i></i></div>
            </div>
            <div class="observation-status" data-status-panel>
                <p data-status role="status">Chargement de la vue spatiale…</p>
                <button class="retry" type="button" data-retry hidden>Réessayer</button>
            </div>
        </div>

        <div class="flight-controls">
            <button class="flight-arrow" type="button" data-direction="-1" aria-label="Destination précédente" aria-keyshortcuts="ArrowLeft" disabled></button>
            <div class="destination" aria-live="polite" aria-atomic="true">
                <p data-location>Désert du Namib</p>
                <h2 data-destination>Terre</h2>
            </div>
            <button class="flight-arrow" type="button" data-direction="1" aria-label="Destination suivante" aria-keyshortcuts="ArrowRight" disabled></button>
        </div>
    </section>

    <footer class="flight-credit">
        <span>Représentation hors échelle</span>
        <span><a href="https://sketchfab.com/3d-models/low-poly-earth-c99483d5e2a94ca8b4f3579145584beb">Terre par Konstantin Keller</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></span>
    </footer>
</section>
