<section class="exploration" data-exploration>
    <section class="mission-briefing" data-briefing aria-labelledby="briefing-title">
        <div class="briefing-orbit" aria-hidden="true"><span class="briefing-orbit__ring"></span><span class="briefing-orbit__planet"></span></div>
        <div class="briefing-shell briefing-shell--crawl">
            <p class="briefing-eyebrow"><span></span> Nuit de l&#8217;Info 2026 <span>&#183;</span> Briefing de mission</p>
            <div class="briefing-crawl" aria-label="Pr&#233;sentation de la mission et de son &#233;quipage">
                <div class="briefing-crawl__text">
                    <h1 id="briefing-title">Mission<br><span>Namib</span></h1>
                    <p class="briefing-crawl__lead">Une nouvelle exploration commence aux confins de la Terre.</p>
                    <p>Depuis le hublot de l&#8217;ISS, notre &#233;quipage part &#224; la d&#233;couverte du d&#233;sert du Namib et d&#8217;une base lunaire. Faites pivoter la vue pour parcourir ces deux destinations dans une exploration spatiale interactive.</p>
                    <p class="briefing-crawl__crew-title">&#201;quipage de la mission</p>
                    <p class="briefing-crawl__crew">Andr&#233; Pereira<br>Evan Fayemendy<br>Bilel Abaybi<br>Maxime Digne</p>
                    <p class="briefing-crawl__closing">Bonne mission et bonne chance</p>
                </div>
            </div>
            <div class="briefing-actions">
                <button class="launch-button" type="button" data-launch><span class="launch-button__label">Lancer la mission</span><span class="launch-button__arrow" aria-hidden="true"></span></button>
            </div>
        </div>
    </section>

    <div class="exploration-screen" data-exploration-screen inert>
        <header class="flight-heading"><p>Mission Namib</p><h2>Vue depuis l&#8217;ISS</h2></header>
        <section class="carousel" aria-label="Destinations vues depuis l&#8217;ISS" aria-roledescription="carrousel">
            <div class="porthole">
                <div class="porthole-glass" data-viewport aria-hidden="true"><div class="orbit-trails"><i></i><i></i><i></i><i></i></div></div>
                <div class="observation-status" data-status-panel>
                    <p data-status role="status">Chargement de la vue spatiale&#8230;</p>
                    <button class="retry" type="button" data-retry hidden>R&#233;essayer</button>
                </div>
            </div>
            <div class="flight-controls">
                <button class="flight-arrow" type="button" data-direction="-1" aria-label="Destination pr&#233;c&#233;dente" aria-keyshortcuts="ArrowLeft" disabled></button>
                <div class="destination" aria-live="polite" aria-atomic="true"><p data-location>D&#233;sert du Namib</p><h2 data-destination tabindex="-1">Terre</h2></div>
                <button class="flight-arrow" type="button" data-direction="1" aria-label="Destination suivante" aria-keyshortcuts="ArrowRight" disabled></button>
            </div>
        </section>
        <footer class="flight-credit"><span>representation hors echelle</span></footer>
    </div>
</section>