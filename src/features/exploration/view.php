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
    <p class="visually-hidden" data-destination aria-live="polite"></p>
</section>
