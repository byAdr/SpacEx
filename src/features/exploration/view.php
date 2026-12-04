<section class="exploration" data-exploration aria-label="Exploration spatiale">
    <h1 class="visually-hidden" tabindex="-1">Mission SpacEx</h1>
    <div class="space" data-viewport aria-hidden="true">
        <div class="warp-veil"></div>
    </div>
    <div class="scene-status" data-status-panel>
        <p data-status role="status">Chargement de la vue spatiale…</p>
        <span class="scene-spinner" aria-hidden="true"></span>
        <button class="retry" type="button" data-retry aria-label="Réessayer" hidden></button>
    </div>
    <section class="cockpit-hud" data-cockpit hidden aria-label="Commandes du cockpit">
        <header class="cockpit-topbar">
            <div class="cockpit-target">
                <h2 tabindex="-1" data-cockpit-target></h2>
                <span data-cockpit-state></span>
            </div>
        </header>
        <div class="cockpit-stage">
            <div class="cockpit-fallback" aria-hidden="true">
                <div class="cockpit-fallback-target"></div>
                <div class="cockpit-fallback-frame"></div>
                <div class="cockpit-fallback-console"><i></i><i></i><i></i></div>
            </div>
            <div class="cockpit-scene" data-cockpit-viewport aria-hidden="true"></div>
            <div class="cockpit-holograms" aria-hidden="true" data-cockpit-holograms>
                <?php for ($screen = 0; $screen < 3; $screen++): ?>
                    <div class="cockpit-hologram">
                        <div class="cockpit-hologram-window">
                            <h3></h3>
                            <dl></dl>
                            <small data-panel-note></small>
                        </div>
                    </div>
                <?php endfor; ?>
            </div>
            <div class="cockpit-console" aria-label="Tableau de bord" role="group">
                <section class="cockpit-console-screen cockpit-monitor cockpit-console-port" data-console-screen aria-labelledby="cockpit-screens">
                    <h3 id="cockpit-screens">Écrans du cockpit</h3>
                    <div class="cockpit-monitor-content" tabindex="0" role="region" aria-label="Relevés du cockpit">
                        <dl class="cockpit-monitor-status" data-cockpit-summary></dl>
                        <details class="cockpit-monitor-details">
                            <summary>Relevés détaillés</summary>
                            <div class="cockpit-panels" data-cockpit-panels>
                                <?php for ($screen = 0; $screen < 3; $screen++): ?>
                                    <section class="cockpit-panel">
                                        <h4></h4>
                                        <dl></dl>
                                        <p data-panel-detail></p>
                                        <small data-panel-note></small>
                                    </section>
                                <?php endfor; ?>
                            </div>
                            <p class="cockpit-weather-credit" data-weather-credit hidden>
                                <a href="https://open-meteo.com/">Open-Meteo</a> ·
                                <a href="https://www.sossusvlei.org/attractions/">Repères du Namib</a>
                            </p>
                        </details>
                        <button type="button" class="cockpit-monitor-action" data-raid-track hidden>Démarrer le suivi simulé</button>
                    </div>
                </section>
                <div class="cockpit-console-screen cockpit-console-center" data-console-screen>
                    <div class="cockpit-holo-controls" role="group" aria-label="Commandes d’approche">
                        <button type="button" class="cockpit-holo-action cockpit-holo-engage" data-cockpit-land></button>
                        <a class="cockpit-holo-action cockpit-holo-engage" data-cockpit-enter hidden></a>
                        <button type="button" class="cockpit-holo-action cockpit-holo-abort" data-cockpit-orbit>Renoncer</button>
                    </div>
                </div>
                <section class="cockpit-console-screen cockpit-monitor cockpit-console-starboard" data-console-screen aria-labelledby="cockpit-flight">
                    <h3 id="cockpit-flight">Instruments de vol</h3>
                    <div class="cockpit-monitor-content" tabindex="0" role="region" aria-label="Télémétrie de vol">
                        <dl class="cockpit-flight-instruments">
                            <div><dt>Vitesse</dt><dd data-telemetry-speed></dd></div>
                            <div><dt data-distance-label>Altitude</dt><dd data-telemetry-distance></dd></div>
                            <div><dt>Carburant</dt><dd data-telemetry-fuel></dd></div>
                            <div><dt>Oxygène</dt><dd>96 %</dd></div>
                            <div><dt>Coque</dt><dd>100 %</dd></div>
                        </dl>
                        <div class="cockpit-monitor-meta">
                            <small>Valeurs simulées</small>
                            <button type="button" class="cockpit-monitor-action" data-cockpit-mode>Passer en vue légère</button>
                        </div>
                    </div>
                </section>
            </div>
        </div>
        <footer class="cockpit-controls">
            <div class="cockpit-control-deck">
                <nav class="mission-points" aria-label="Points de mission" data-mission-points>
                    <a class="cockpit-key mission-point" href="<?= $escape($base . '/namib/') ?>" data-body="earth" data-point="namib">Namib</a>
                    <button class="cockpit-key mission-point" type="button" data-body="earth" data-point="chartres">Chartres</button>
                    <a class="cockpit-key mission-point" href="<?= $escape($base . '/iss/') ?>" data-body="station" data-point="analysis">Poste d’analyse</a>
                    <a class="cockpit-key mission-point" href="<?= $escape($base . '/lune/') ?>" data-body="moon" data-point="lunar-base">Base lunaire</a>
                </nav>
                <p class="cockpit-annunciator" data-landing-status role="status"></p>
            </div>
            <p class="cockpit-fallback-notice" data-cockpit-fallback hidden>Vue légère active. Vous pouvez poursuivre la mission.</p>
            <p class="cockpit-raid-alert" data-raid-alert role="status" hidden></p>
        </footer>
    </section>
    <nav class="space-destinations" aria-label="Destinations">
        <a class="space-target" href="#/camp" aria-label="Terre — Camp du Namib"><span>Terre</span></a>
        <a class="space-target" href="#/iss" aria-label="ISS — Station spatiale internationale"><span>ISS</span></a>
        <a class="space-target" href="#/lune" aria-label="Lune — Base lunaire"><span>Lune</span></a>
    </nav>
    <footer class="flight-footer">
        <a class="github-link" href="https://github.com/byAdr/SpacEx" aria-label="Dépôt SpacEx sur GitHub">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path fill="currentColor" d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943"/>
            </svg>
        </a>
    </footer>
    <p class="visually-hidden" data-destination aria-live="polite"></p>
    <dialog class="relic-transmission" aria-label="Transmission holographique de Chartres" data-relic>
        <div class="relic-beam" aria-hidden="true"></div>
        <div class="relic-signal">
            <img src="<?= $escape($base . '/media/chartres-relic.jpg') ?>" alt="Photo de l’équipe Mission SpacEx" width="1080" height="1440" loading="lazy">
        </div>
        <form method="dialog">
            <button type="submit" aria-label="Fermer la transmission" autofocus>×</button>
        </form>
    </dialog>
</section>
