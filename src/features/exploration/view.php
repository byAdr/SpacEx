<section class="exploration" data-exploration aria-label="Exploration spatiale">
    <h1 class="visually-hidden">Mission Namib</h1>
    <div class="space" data-viewport aria-hidden="true">
        <div class="shooting-stars"></div>
        <div class="flight-trail" data-flight-trail><i></i><i></i><i></i></div>
        <div class="arrival-glow"></div>
    </div>
    <div class="scene-status" data-status-panel>
        <p class="visually-hidden" data-status role="status">Chargement de la vue spatiale…</p>
        <span class="scene-spinner" aria-hidden="true"></span>
        <button class="retry" type="button" data-retry aria-label="Réessayer" hidden></button>
    </div>
    <nav class="space-destinations" aria-label="Destinations">
        <a class="space-target" href="#/camp" aria-label="Terre — Camp du Namib"><span>Terre</span></a>
        <a class="space-target" href="#/iss" aria-label="ISS — Station spatiale internationale"><span>ISS</span></a>
        <a class="space-target" href="#/lune" aria-label="Lune — Base lunaire"><span>Lune</span></a>
    </nav>
    <p class="map-scale">Représentation hors échelle</p>
    <p class="visually-hidden" data-destination aria-live="polite"></p>
    <dialog class="destination-preview" aria-labelledby="destination-title" data-preview>
        <h2 id="destination-title"></h2>
        <p data-preview-details></p>
        <button type="button" data-return autofocus>Revenir à l’exploration</button>
    </dialog>
</section>
