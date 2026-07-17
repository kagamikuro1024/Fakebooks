# Pancake POS Endpoint Reference

Snapshot source: `https://docs.pancake.biz/pos/api/openapi.json?lang=en`

Operations: `106` | Base URL: `https://pos.pages.fm/api/v1` | Auth: `api_key` query parameter unless an operation says otherwise.

Legend: `*` means a required object field; `?` means optional. The schema is a compact outline; consult `pos-openapi.json` for descriptions, examples, and deeply nested fields.

## Address

### `GET /geo/communes` — List of communes
Does: Get list of communes
Expects:
- `district_id` (query, required, string) — District ID of communes you want to retrieve. Get district ID in api GET /geo/districts
- `province_id` (query, required, string) — Province ID of communes you want to retrieve. Get province ID in api GET /geo/provinces
Returns:
- `200` Success: `application/json` object{data?: array<object>}

### `GET /geo/districts` — List of districts
Does: Get list of districts
Expects:
- `province_id` (query, required, string) — Province ID of districts you want to retrieve. Get province ID in api GET /geo/provinces
Returns:
- `200` Success: `application/json` object{data?: array<object>}

### `GET /geo/provinces` — List of provinces and cities
Does: Get list of provinces and cities
Expects:
- `country_code` (query, required, string) — Country code (for example, Vietnam country code is 84)
- `is_new` (query, optional, boolean) — New province (for country Viet Nam)
- `all` (query, optional, boolean) — All provinces including old and new (for country Viet Nam)
Returns:
- `200` Success: `application/json` object{data?: array<object>}

## Ads Manager

### `GET /shops/{SHOP_ID}/ads_manager/ad_accounts` — List of ad accounts
Does: Get list of ad accounts
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Number of records per page
Returns:
- `200` Success: `application/json` AdAccount

### `GET /shops/{SHOP_ID}/ads_manager/ad_sets_v2` — List of ad sets
Does: Get list of ad sets
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Number of records per page
- `select_fields` (query, optional, string) — Comma-separated list of additional `insights` fields to include in the response. When specified, only the listed fields are returned inside `insights` (in addition to the always-present base metrics). **Performance** - `ad_performance_session` — Overall performance - `spend` — Amount spent - `reach` — Instant Experience reach - `impressions` — Impressions - `clicks` — Clicks (all) - `frequency` — Frequency - `cpp` — CPP - `cpm` — CPM - `cpc` — CPC - `ctr` — CTR - `cost_per_1000_accounts_center_reach` — Cost per 1000 accounts center reach - `cost_per_result` — Cost per result - `avg_purchase_conversion_value` — Average purchase conversion value - `indicator_result` — Result - `result_roas` — Result ROAS **Engagement** - `ad_engagement_session` — Engagement - `link_click` — Link clicks - `like` — Facebook likes - `comment` — Post comments - `post_engagement` — Post engagements - `post_reaction` — Post reactions - `post` — Post shares - `onsite_conversion_post_save` — Post saves - `photo_view` — Photo views - `video_view` — Video plays (≥3s) - `inline_link_click_ctr` — CTR (link click-through rate) - `outbound_click` — Outbound clicks - `onsite_conversion_messaging_conversation_started_7d` — Messaging conversations started - `onsite_conversion_messaging_first_reply` — New messaging contacts - `onsite_conversion_messaging_block` — Messaging blocks - `video_thruplay_watched_actions` — ThruPlays - `video_play_actions` — Video plays - `video_p25_watched_actions` — Video plays at 25% - `video_p50_watched_actions` — Video plays at 50% - `video_p75_watched_actions` — Video plays at 75% - `video_p95_watched_actions` — Video plays at 95% - `video_p100_watched_actions` — Video plays at 100% - `estimated_ad_recallers` — Estimated ad recall lift (people) - `cost_per_outbound_click` — Cost per outbound click - `cost_per_thruplay` — Cost per ThruPlay - `outbound_clicks_ctr` — Outbound CTR - `cost_per_post_engagement` — Cost per post engagement - `estimated_ad_recall_rate` — Estimated ad recall lift rate - `cost_per_estimated_ad_recallers` — Cost per estimated ad recall lift - `cost_per_messaging_conversation_started` — Cost per messaging conversation started **Conversion** *Leads* - `lead` — Leads - `website_lead` — Website leads - `offline_lead` — Offline leads - `meta_lead` — Meta leads - `lead_conversion_value` — Lead conversion value - `website_lead_conversion_value` — Website lead conversion value - `offline_lead_conversion_value` — Offline lead conversion value - `meta_lead_conversion_value` — Meta lead conversion value - `cost_per_lead` — Cost per lead *Purchases* - `omni_purchase` — Purchases - `inapp_omni_purchase` — In-app purchases - `website_omni_purchase` — Website purchases - `offline_omni_purchase` — Offline purchases - `meta_omni_purchase` — Meta purchases - `omni_purchase_conversion_value` — Purchase conversion value - `inapp_omni_purchase_conversion_value` — In-app purchase conversion value - `website_omni_purchase_conversion_value` — Website purchase conversion value - `offline_omni_purchase_conversion_value` — Offline purchase conversion value - `meta_omni_purchase_conversion_value` — Meta purchase conversion value - `cost_per_omni_purchase` — Cost per purchase *Checkout initiated* - `omni_initiated_checkout` — Checkout initiated - `inapp_omni_initiated_checkout` — In-app checkout initiated - `website_omni_initiated_checkout` — Website checkout initiated - `offline_omni_initiated_checkout` — Offline checkout initiated - `meta_omni_initiated_checkout` — Meta checkout initiated - `omni_initiated_checkout_conversion_value` — Checkout initiation conversion value - `inapp_omni_initiated_checkout_conversion_value` — In-app checkout initiation conversion value - `website_omni_initiated_checkout_conversion_value` — Website checkout initiation conversion value - `offline_omni_initiated_checkout_conversion_value` — Offline checkout initiation conversion value - `meta_omni_initiated_checkout_conversion_value` — Meta checkout initiation conversion value - `cost_per_omni_initiated_checkout` — Cost per checkout initiated *Registrations completed* - `omni_complete_registration` — Registrations completed - `inapp_omni_complete_registration` — In-app registrations completed - `website_omni_complete_registration` — Website registrations completed - `offline_omni_complete_registration` — Offline registrations completed - `omni_complete_registration_conversion_value` — Registration completion conversion value - `inapp_omni_complete_registration_conversion_value` — In-app registration completion conversion value - `website_omni_complete_registration_conversion_value` — Website registration completion conversion value - `offline_omni_complete_registration_conversion_value` — Offline registration completion conversion value - `cost_per_omni_complete_registration` — Cost per registration completed *Content views* - `omni_view_content` — Content views - `inapp_omni_view_content` — In-app content views - `website_omni_view_content` — Website content views - `offline_omni_view_content` — Offline content views - `meta_omni_view_content` — Meta content views - `omni_view_content_conversion_value` — Content view conversion value - `inapp_omni_view_content_conversion_value` — In-app content view conversion value - `website_omni_view_content_conversion_value` — Website content view conversion value - `offline_omni_view_content_conversion_value` — Offline content view conversion value - `meta_omni_view_content_conversion_value` — Meta content view conversion value - `cost_per_omni_view_content` — Cost per content view *Searches* - `omni_search` — Searches - `inapp_omni_search` — In-app searches - `website_omni_search` — Website searches - `offline_omni_search` — Offline searches - `omni_search_conversion_value` — Search conversion value - `inapp_omni_search_conversion_value` — In-app search conversion value - `website_omni_search_conversion_value` — Website search conversion value - `offline_omni_search_conversion_value` — Offline search conversion value - `cost_per_omni_search` — Cost per search *Add to cart* - `omni_add_to_cart` — Add to cart - `inapp_omni_add_to_cart` — In-app add to cart - `website_omni_add_to_cart` — Website add to cart - `offline_omni_add_to_cart` — Offline add to cart - `meta_omni_add_to_cart` — Meta add to cart - `omni_add_to_cart_conversion_value` — Add-to-cart conversion value - `inapp_omni_add_to_cart_conversion_value` — In-app add-to-cart conversion value - `website_omni_add_to_cart_conversion_value` — Website add-to-cart conversion value - `offline_omni_add_to_cart_conversion_value` — Offline add-to-cart conversion value - `meta_omni_add_to_cart_conversion_value` — Meta add-to-cart conversion value - `cost_per_omni_add_to_cart` — Cost per add to cart *Add to wishlist* - `omni_add_to_wishlist` — Add to wishlist - `inapp_omni_add_to_wishlist` — In-app add to wishlist - `website_omni_add_to_wishlist` — Website add to wishlist - `offline_omni_add_to_wishlist` — Offline add to wishlist - `meta_omni_add_to_wishlist` — Meta add to wishlist - `omni_add_to_wishlist_conversion_value` — Add-to-wishlist conversion value - `inapp_omni_add_to_wishlist_conversion_value` — In-app add-to-wishlist conversion value - `website_omni_add_to_wishlist_conversion_value` — Website add-to-wishlist conversion value - `offline_omni_add_to_wishlist_conversion_value` — Offline add-to-wishlist conversion value - `meta_omni_add_to_wishlist_conversion_value` — Meta add-to-wishlist conversion value - `cost_per_omni_add_to_wishlist` — Cost per add to wishlist *Product customizations* - `customize_product_total` — Product customizations - `inapp_customize_product_total` — In-app product customizations - `website_customize_product_total` — Website product customizations - `offline_customize_product_total` — Offline product customizations - `customize_product_total_conversion_value` — Product customization conversion value - `inapp_customize_product_total_conversion_value` — In-app product customization conversion value - `website_customize_product_total_conversion_value` — Website product customization conversion value - `offline_customize_product_total_conversion_value` — Offline product customization conversion value - `cost_per_customize_product_total` — Cost per product customization *Trials started* - `start_trial_total` — Trials started - `inapp_start_trial_total` — In-app trials started - `website_start_trial_total` — Website trials started - `offline_start_trial_total` — Offline trials started - `start_trial_total_conversion_value` — Trial start conversion value - `inapp_start_trial_total_conversion_value` — In-app trial start conversion value - `website_start_trial_total_conversion_value` — Website trial start conversion value - `offline_start_trial_total_conversion_value` — Offline trial start conversion value - `cost_per_start_trial_total` — Cost per trial started *Subscriptions* - `subscribe_total` — Subscriptions - `inapp_subscribe_total` — In-app subscriptions - `website_subscribe_total` — Website subscriptions - `offline_subscribe_total` — Offline subscriptions - `subscribe_total_conversion_value` — Subscription conversion value - `inapp_subscribe_total_conversion_value` — In-app subscription conversion value - `website_subscribe_total_conversion_value` — Website subscription conversion value - `offline_subscribe_total_conversion_value` — Offline subscription conversion value - `cost_per_subscribe_total` — Cost per subscription *Applications submitted* - `submit_application_total` — Applications submitted - `inapp_submit_application_total` — In-app applications submitted - `website_submit_application_total` — Website applications submitted - `offline_submit_application_total` — Offline applications submitted - `meta_submit_application_total` — Meta applications submitted - `submit_application_total_conversion_value` — Application submission conversion value - `inapp_submit_application_total_conversion_value` — In-app application submission conversion value - `website_submit_application_total_conversion_value` — Website application submission conversion value - `offline_submit_application_total_conversion_value` — Offline application submission conversion value - `meta_submit_application_total_conversion_value` — Meta application submission conversion value - `cost_per_submit_application_total` — Cost per application submitted *Contacts* - `contact_total` — Contacts - `inapp_contact_total` — In-app contacts - `website_contact_total` — Website contacts - `offline_contact_total` — Offline contacts - `contact_total_conversion_value` — Contact conversion value - `inapp_contact_total_conversion_value` — In-app contact conversion value - `website_contact_total_conversion_value` — Website contact conversion value - `offline_contact_total_conversion_value` — Offline contact conversion value - `cost_per_contact_total` — Cost per contact *Landing page views* - `landing_page_view` — Landing page views - `inapp_landing_page_view` — In-app landing page views - `website_landing_page_view` — Website landing page views - `cost_per_landing_page_view` — Cost per landing page view *Orders* - `order_created` — Orders created - `order_shipped` — Orders shipped *Purchase ROAS* - `purchase_roas` — Purchase ROAS - `inapp_purchase_roas` — In-app purchase ROAS - `website_purchase_roas` — Website purchase ROAS
Returns:
- `200` Success: `application/json` AdSetListResponse

### `GET /shops/{SHOP_ID}/ads_manager/ads_v2` — List of ads
Does: Get list of ads
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Number of records per page
- `select_fields` (query, optional, string) — Comma-separated list of additional `insights` fields to include in the response. When specified, only the listed fields are returned inside `insights` (in addition to the always-present base metrics). **Performance** - `ad_performance_session` — Overall performance - `spend` — Amount spent - `reach` — Instant Experience reach - `impressions` — Impressions - `clicks` — Clicks (all) - `frequency` — Frequency - `cpp` — CPP - `cpm` — CPM - `cpc` — CPC - `ctr` — CTR - `cost_per_1000_accounts_center_reach` — Cost per 1000 accounts center reach - `cost_per_result` — Cost per result - `avg_purchase_conversion_value` — Average purchase conversion value - `indicator_result` — Result - `result_roas` — Result ROAS **Engagement** - `ad_engagement_session` — Engagement - `link_click` — Link clicks - `like` — Facebook likes - `comment` — Post comments - `post_engagement` — Post engagements - `post_reaction` — Post reactions - `post` — Post shares - `onsite_conversion_post_save` — Post saves - `photo_view` — Photo views - `video_view` — Video plays (≥3s) - `inline_link_click_ctr` — CTR (link click-through rate) - `outbound_click` — Outbound clicks - `onsite_conversion_messaging_conversation_started_7d` — Messaging conversations started - `onsite_conversion_messaging_first_reply` — New messaging contacts - `onsite_conversion_messaging_block` — Messaging blocks - `video_thruplay_watched_actions` — ThruPlays - `video_play_actions` — Video plays - `video_p25_watched_actions` — Video plays at 25% - `video_p50_watched_actions` — Video plays at 50% - `video_p75_watched_actions` — Video plays at 75% - `video_p95_watched_actions` — Video plays at 95% - `video_p100_watched_actions` — Video plays at 100% - `estimated_ad_recallers` — Estimated ad recall lift (people) - `cost_per_outbound_click` — Cost per outbound click - `cost_per_thruplay` — Cost per ThruPlay - `outbound_clicks_ctr` — Outbound CTR - `cost_per_post_engagement` — Cost per post engagement - `estimated_ad_recall_rate` — Estimated ad recall lift rate - `cost_per_estimated_ad_recallers` — Cost per estimated ad recall lift - `cost_per_messaging_conversation_started` — Cost per messaging conversation started **Conversion** *Leads* - `lead` — Leads - `website_lead` — Website leads - `offline_lead` — Offline leads - `meta_lead` — Meta leads - `lead_conversion_value` — Lead conversion value - `website_lead_conversion_value` — Website lead conversion value - `offline_lead_conversion_value` — Offline lead conversion value - `meta_lead_conversion_value` — Meta lead conversion value - `cost_per_lead` — Cost per lead *Purchases* - `omni_purchase` — Purchases - `inapp_omni_purchase` — In-app purchases - `website_omni_purchase` — Website purchases - `offline_omni_purchase` — Offline purchases - `meta_omni_purchase` — Meta purchases - `omni_purchase_conversion_value` — Purchase conversion value - `inapp_omni_purchase_conversion_value` — In-app purchase conversion value - `website_omni_purchase_conversion_value` — Website purchase conversion value - `offline_omni_purchase_conversion_value` — Offline purchase conversion value - `meta_omni_purchase_conversion_value` — Meta purchase conversion value - `cost_per_omni_purchase` — Cost per purchase *Checkout initiated* - `omni_initiated_checkout` — Checkout initiated - `inapp_omni_initiated_checkout` — In-app checkout initiated - `website_omni_initiated_checkout` — Website checkout initiated - `offline_omni_initiated_checkout` — Offline checkout initiated - `meta_omni_initiated_checkout` — Meta checkout initiated - `omni_initiated_checkout_conversion_value` — Checkout initiation conversion value - `inapp_omni_initiated_checkout_conversion_value` — In-app checkout initiation conversion value - `website_omni_initiated_checkout_conversion_value` — Website checkout initiation conversion value - `offline_omni_initiated_checkout_conversion_value` — Offline checkout initiation conversion value - `meta_omni_initiated_checkout_conversion_value` — Meta checkout initiation conversion value - `cost_per_omni_initiated_checkout` — Cost per checkout initiated *Registrations completed* - `omni_complete_registration` — Registrations completed - `inapp_omni_complete_registration` — In-app registrations completed - `website_omni_complete_registration` — Website registrations completed - `offline_omni_complete_registration` — Offline registrations completed - `omni_complete_registration_conversion_value` — Registration completion conversion value - `inapp_omni_complete_registration_conversion_value` — In-app registration completion conversion value - `website_omni_complete_registration_conversion_value` — Website registration completion conversion value - `offline_omni_complete_registration_conversion_value` — Offline registration completion conversion value - `cost_per_omni_complete_registration` — Cost per registration completed *Content views* - `omni_view_content` — Content views - `inapp_omni_view_content` — In-app content views - `website_omni_view_content` — Website content views - `offline_omni_view_content` — Offline content views - `meta_omni_view_content` — Meta content views - `omni_view_content_conversion_value` — Content view conversion value - `inapp_omni_view_content_conversion_value` — In-app content view conversion value - `website_omni_view_content_conversion_value` — Website content view conversion value - `offline_omni_view_content_conversion_value` — Offline content view conversion value - `meta_omni_view_content_conversion_value` — Meta content view conversion value - `cost_per_omni_view_content` — Cost per content view *Searches* - `omni_search` — Searches - `inapp_omni_search` — In-app searches - `website_omni_search` — Website searches - `offline_omni_search` — Offline searches - `omni_search_conversion_value` — Search conversion value - `inapp_omni_search_conversion_value` — In-app search conversion value - `website_omni_search_conversion_value` — Website search conversion value - `offline_omni_search_conversion_value` — Offline search conversion value - `cost_per_omni_search` — Cost per search *Add to cart* - `omni_add_to_cart` — Add to cart - `inapp_omni_add_to_cart` — In-app add to cart - `website_omni_add_to_cart` — Website add to cart - `offline_omni_add_to_cart` — Offline add to cart - `meta_omni_add_to_cart` — Meta add to cart - `omni_add_to_cart_conversion_value` — Add-to-cart conversion value - `inapp_omni_add_to_cart_conversion_value` — In-app add-to-cart conversion value - `website_omni_add_to_cart_conversion_value` — Website add-to-cart conversion value - `offline_omni_add_to_cart_conversion_value` — Offline add-to-cart conversion value - `meta_omni_add_to_cart_conversion_value` — Meta add-to-cart conversion value - `cost_per_omni_add_to_cart` — Cost per add to cart *Add to wishlist* - `omni_add_to_wishlist` — Add to wishlist - `inapp_omni_add_to_wishlist` — In-app add to wishlist - `website_omni_add_to_wishlist` — Website add to wishlist - `offline_omni_add_to_wishlist` — Offline add to wishlist - `meta_omni_add_to_wishlist` — Meta add to wishlist - `omni_add_to_wishlist_conversion_value` — Add-to-wishlist conversion value - `inapp_omni_add_to_wishlist_conversion_value` — In-app add-to-wishlist conversion value - `website_omni_add_to_wishlist_conversion_value` — Website add-to-wishlist conversion value - `offline_omni_add_to_wishlist_conversion_value` — Offline add-to-wishlist conversion value - `meta_omni_add_to_wishlist_conversion_value` — Meta add-to-wishlist conversion value - `cost_per_omni_add_to_wishlist` — Cost per add to wishlist *Product customizations* - `customize_product_total` — Product customizations - `inapp_customize_product_total` — In-app product customizations - `website_customize_product_total` — Website product customizations - `offline_customize_product_total` — Offline product customizations - `customize_product_total_conversion_value` — Product customization conversion value - `inapp_customize_product_total_conversion_value` — In-app product customization conversion value - `website_customize_product_total_conversion_value` — Website product customization conversion value - `offline_customize_product_total_conversion_value` — Offline product customization conversion value - `cost_per_customize_product_total` — Cost per product customization *Trials started* - `start_trial_total` — Trials started - `inapp_start_trial_total` — In-app trials started - `website_start_trial_total` — Website trials started - `offline_start_trial_total` — Offline trials started - `start_trial_total_conversion_value` — Trial start conversion value - `inapp_start_trial_total_conversion_value` — In-app trial start conversion value - `website_start_trial_total_conversion_value` — Website trial start conversion value - `offline_start_trial_total_conversion_value` — Offline trial start conversion value - `cost_per_start_trial_total` — Cost per trial started *Subscriptions* - `subscribe_total` — Subscriptions - `inapp_subscribe_total` — In-app subscriptions - `website_subscribe_total` — Website subscriptions - `offline_subscribe_total` — Offline subscriptions - `subscribe_total_conversion_value` — Subscription conversion value - `inapp_subscribe_total_conversion_value` — In-app subscription conversion value - `website_subscribe_total_conversion_value` — Website subscription conversion value - `offline_subscribe_total_conversion_value` — Offline subscription conversion value - `cost_per_subscribe_total` — Cost per subscription *Applications submitted* - `submit_application_total` — Applications submitted - `inapp_submit_application_total` — In-app applications submitted - `website_submit_application_total` — Website applications submitted - `offline_submit_application_total` — Offline applications submitted - `meta_submit_application_total` — Meta applications submitted - `submit_application_total_conversion_value` — Application submission conversion value - `inapp_submit_application_total_conversion_value` — In-app application submission conversion value - `website_submit_application_total_conversion_value` — Website application submission conversion value - `offline_submit_application_total_conversion_value` — Offline application submission conversion value - `meta_submit_application_total_conversion_value` — Meta application submission conversion value - `cost_per_submit_application_total` — Cost per application submitted *Contacts* - `contact_total` — Contacts - `inapp_contact_total` — In-app contacts - `website_contact_total` — Website contacts - `offline_contact_total` — Offline contacts - `contact_total_conversion_value` — Contact conversion value - `inapp_contact_total_conversion_value` — In-app contact conversion value - `website_contact_total_conversion_value` — Website contact conversion value - `offline_contact_total_conversion_value` — Offline contact conversion value - `cost_per_contact_total` — Cost per contact *Landing page views* - `landing_page_view` — Landing page views - `inapp_landing_page_view` — In-app landing page views - `website_landing_page_view` — Website landing page views - `cost_per_landing_page_view` — Cost per landing page view *Orders* - `order_created` — Orders created - `order_shipped` — Orders shipped *Purchase ROAS* - `purchase_roas` — Purchase ROAS - `inapp_purchase_roas` — In-app purchase ROAS - `website_purchase_roas` — Website purchase ROAS
Returns:
- `200` Success: `application/json` AdListResponse

### `GET /shops/{SHOP_ID}/ads_manager/campaigns_v2` — List of ad campaigns
Does: Get list of ad campaigns
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Number of records per page
- `select_fields` (query, optional, string) — Comma-separated list of additional `insights` fields to include in the response. When specified, only the listed fields are returned inside `insights` (in addition to the always-present base metrics). **Performance** - `ad_performance_session` — Overall performance - `spend` — Amount spent - `reach` — Instant Experience reach - `impressions` — Impressions - `clicks` — Clicks (all) - `frequency` — Frequency - `cpp` — CPP - `cpm` — CPM - `cpc` — CPC - `ctr` — CTR - `cost_per_1000_accounts_center_reach` — Cost per 1000 accounts center reach - `cost_per_result` — Cost per result - `avg_purchase_conversion_value` — Average purchase conversion value - `indicator_result` — Result - `result_roas` — Result ROAS **Engagement** - `ad_engagement_session` — Engagement - `link_click` — Link clicks - `like` — Facebook likes - `comment` — Post comments - `post_engagement` — Post engagements - `post_reaction` — Post reactions - `post` — Post shares - `onsite_conversion_post_save` — Post saves - `photo_view` — Photo views - `video_view` — Video plays (≥3s) - `inline_link_click_ctr` — CTR (link click-through rate) - `outbound_click` — Outbound clicks - `onsite_conversion_messaging_conversation_started_7d` — Messaging conversations started - `onsite_conversion_messaging_first_reply` — New messaging contacts - `onsite_conversion_messaging_block` — Messaging blocks - `video_thruplay_watched_actions` — ThruPlays - `video_play_actions` — Video plays - `video_p25_watched_actions` — Video plays at 25% - `video_p50_watched_actions` — Video plays at 50% - `video_p75_watched_actions` — Video plays at 75% - `video_p95_watched_actions` — Video plays at 95% - `video_p100_watched_actions` — Video plays at 100% - `estimated_ad_recallers` — Estimated ad recall lift (people) - `cost_per_outbound_click` — Cost per outbound click - `cost_per_thruplay` — Cost per ThruPlay - `outbound_clicks_ctr` — Outbound CTR - `cost_per_post_engagement` — Cost per post engagement - `estimated_ad_recall_rate` — Estimated ad recall lift rate - `cost_per_estimated_ad_recallers` — Cost per estimated ad recall lift - `cost_per_messaging_conversation_started` — Cost per messaging conversation started **Conversion** *Leads* - `lead` — Leads - `website_lead` — Website leads - `offline_lead` — Offline leads - `meta_lead` — Meta leads - `lead_conversion_value` — Lead conversion value - `website_lead_conversion_value` — Website lead conversion value - `offline_lead_conversion_value` — Offline lead conversion value - `meta_lead_conversion_value` — Meta lead conversion value - `cost_per_lead` — Cost per lead *Purchases* - `omni_purchase` — Purchases - `inapp_omni_purchase` — In-app purchases - `website_omni_purchase` — Website purchases - `offline_omni_purchase` — Offline purchases - `meta_omni_purchase` — Meta purchases - `omni_purchase_conversion_value` — Purchase conversion value - `inapp_omni_purchase_conversion_value` — In-app purchase conversion value - `website_omni_purchase_conversion_value` — Website purchase conversion value - `offline_omni_purchase_conversion_value` — Offline purchase conversion value - `meta_omni_purchase_conversion_value` — Meta purchase conversion value - `cost_per_omni_purchase` — Cost per purchase *Checkout initiated* - `omni_initiated_checkout` — Checkout initiated - `inapp_omni_initiated_checkout` — In-app checkout initiated - `website_omni_initiated_checkout` — Website checkout initiated - `offline_omni_initiated_checkout` — Offline checkout initiated - `meta_omni_initiated_checkout` — Meta checkout initiated - `omni_initiated_checkout_conversion_value` — Checkout initiation conversion value - `inapp_omni_initiated_checkout_conversion_value` — In-app checkout initiation conversion value - `website_omni_initiated_checkout_conversion_value` — Website checkout initiation conversion value - `offline_omni_initiated_checkout_conversion_value` — Offline checkout initiation conversion value - `meta_omni_initiated_checkout_conversion_value` — Meta checkout initiation conversion value - `cost_per_omni_initiated_checkout` — Cost per checkout initiated *Registrations completed* - `omni_complete_registration` — Registrations completed - `inapp_omni_complete_registration` — In-app registrations completed - `website_omni_complete_registration` — Website registrations completed - `offline_omni_complete_registration` — Offline registrations completed - `omni_complete_registration_conversion_value` — Registration completion conversion value - `inapp_omni_complete_registration_conversion_value` — In-app registration completion conversion value - `website_omni_complete_registration_conversion_value` — Website registration completion conversion value - `offline_omni_complete_registration_conversion_value` — Offline registration completion conversion value - `cost_per_omni_complete_registration` — Cost per registration completed *Content views* - `omni_view_content` — Content views - `inapp_omni_view_content` — In-app content views - `website_omni_view_content` — Website content views - `offline_omni_view_content` — Offline content views - `meta_omni_view_content` — Meta content views - `omni_view_content_conversion_value` — Content view conversion value - `inapp_omni_view_content_conversion_value` — In-app content view conversion value - `website_omni_view_content_conversion_value` — Website content view conversion value - `offline_omni_view_content_conversion_value` — Offline content view conversion value - `meta_omni_view_content_conversion_value` — Meta content view conversion value - `cost_per_omni_view_content` — Cost per content view *Searches* - `omni_search` — Searches - `inapp_omni_search` — In-app searches - `website_omni_search` — Website searches - `offline_omni_search` — Offline searches - `omni_search_conversion_value` — Search conversion value - `inapp_omni_search_conversion_value` — In-app search conversion value - `website_omni_search_conversion_value` — Website search conversion value - `offline_omni_search_conversion_value` — Offline search conversion value - `cost_per_omni_search` — Cost per search *Add to cart* - `omni_add_to_cart` — Add to cart - `inapp_omni_add_to_cart` — In-app add to cart - `website_omni_add_to_cart` — Website add to cart - `offline_omni_add_to_cart` — Offline add to cart - `meta_omni_add_to_cart` — Meta add to cart - `omni_add_to_cart_conversion_value` — Add-to-cart conversion value - `inapp_omni_add_to_cart_conversion_value` — In-app add-to-cart conversion value - `website_omni_add_to_cart_conversion_value` — Website add-to-cart conversion value - `offline_omni_add_to_cart_conversion_value` — Offline add-to-cart conversion value - `meta_omni_add_to_cart_conversion_value` — Meta add-to-cart conversion value - `cost_per_omni_add_to_cart` — Cost per add to cart *Add to wishlist* - `omni_add_to_wishlist` — Add to wishlist - `inapp_omni_add_to_wishlist` — In-app add to wishlist - `website_omni_add_to_wishlist` — Website add to wishlist - `offline_omni_add_to_wishlist` — Offline add to wishlist - `meta_omni_add_to_wishlist` — Meta add to wishlist - `omni_add_to_wishlist_conversion_value` — Add-to-wishlist conversion value - `inapp_omni_add_to_wishlist_conversion_value` — In-app add-to-wishlist conversion value - `website_omni_add_to_wishlist_conversion_value` — Website add-to-wishlist conversion value - `offline_omni_add_to_wishlist_conversion_value` — Offline add-to-wishlist conversion value - `meta_omni_add_to_wishlist_conversion_value` — Meta add-to-wishlist conversion value - `cost_per_omni_add_to_wishlist` — Cost per add to wishlist *Product customizations* - `customize_product_total` — Product customizations - `inapp_customize_product_total` — In-app product customizations - `website_customize_product_total` — Website product customizations - `offline_customize_product_total` — Offline product customizations - `customize_product_total_conversion_value` — Product customization conversion value - `inapp_customize_product_total_conversion_value` — In-app product customization conversion value - `website_customize_product_total_conversion_value` — Website product customization conversion value - `offline_customize_product_total_conversion_value` — Offline product customization conversion value - `cost_per_customize_product_total` — Cost per product customization *Trials started* - `start_trial_total` — Trials started - `inapp_start_trial_total` — In-app trials started - `website_start_trial_total` — Website trials started - `offline_start_trial_total` — Offline trials started - `start_trial_total_conversion_value` — Trial start conversion value - `inapp_start_trial_total_conversion_value` — In-app trial start conversion value - `website_start_trial_total_conversion_value` — Website trial start conversion value - `offline_start_trial_total_conversion_value` — Offline trial start conversion value - `cost_per_start_trial_total` — Cost per trial started *Subscriptions* - `subscribe_total` — Subscriptions - `inapp_subscribe_total` — In-app subscriptions - `website_subscribe_total` — Website subscriptions - `offline_subscribe_total` — Offline subscriptions - `subscribe_total_conversion_value` — Subscription conversion value - `inapp_subscribe_total_conversion_value` — In-app subscription conversion value - `website_subscribe_total_conversion_value` — Website subscription conversion value - `offline_subscribe_total_conversion_value` — Offline subscription conversion value - `cost_per_subscribe_total` — Cost per subscription *Applications submitted* - `submit_application_total` — Applications submitted - `inapp_submit_application_total` — In-app applications submitted - `website_submit_application_total` — Website applications submitted - `offline_submit_application_total` — Offline applications submitted - `meta_submit_application_total` — Meta applications submitted - `submit_application_total_conversion_value` — Application submission conversion value - `inapp_submit_application_total_conversion_value` — In-app application submission conversion value - `website_submit_application_total_conversion_value` — Website application submission conversion value - `offline_submit_application_total_conversion_value` — Offline application submission conversion value - `meta_submit_application_total_conversion_value` — Meta application submission conversion value - `cost_per_submit_application_total` — Cost per application submitted *Contacts* - `contact_total` — Contacts - `inapp_contact_total` — In-app contacts - `website_contact_total` — Website contacts - `offline_contact_total` — Offline contacts - `contact_total_conversion_value` — Contact conversion value - `inapp_contact_total_conversion_value` — In-app contact conversion value - `website_contact_total_conversion_value` — Website contact conversion value - `offline_contact_total_conversion_value` — Offline contact conversion value - `cost_per_contact_total` — Cost per contact *Landing page views* - `landing_page_view` — Landing page views - `inapp_landing_page_view` — In-app landing page views - `website_landing_page_view` — Website landing page views - `cost_per_landing_page_view` — Cost per landing page view *Orders* - `order_created` — Orders created - `order_shipped` — Orders shipped *Purchase ROAS* - `purchase_roas` — Purchase ROAS - `inapp_purchase_roas` — In-app purchase ROAS - `website_purchase_roas` — Website purchase ROAS
Returns:
- `200` Success: `application/json` CampaignListResponse

## Auto Voice

### `POST /shops/{SHOP_ID}/orders/{ORDER_ID}/trigger_call` — Trigger auto voice call for an order
Does: Trigger an automated outbound call (Auto Voice) to the order's customer phone number and play the selected voice. Returns a background job id; the call outcome is delivered asynchronously. The SIP subscription must have the Auto Voice add-on enabled.
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `ORDER_ID` (path, required, string) — Order ID
- body (required): `application/json` object{voice_id*: string}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## CRM

### `GET /shops/{SHOP_ID}/crm/profile` — List of profiles
Does: Get list of CRM profiles
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{success?: boolean, data?: array<object>}

### `GET /shops/{SHOP_ID}/crm/tables` — List of tables
Does: Get list of CRM tables
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{success?: boolean, tables?: array<object>}

### `POST /shops/{SHOP_ID}/crm/tables` — Create table
Does: Create a new CRM table
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{table*: object{name*: string, label*: string}}
Returns:
- `200` Success: `application/json` object{success?: boolean, data?: object{table?: object}}

### `GET /shops/{SHOP_ID}/crm/{TABLE_NAME}/history` — Record history
Does: Get history of changes for a record
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `TABLE_NAME` (path, required, string) — Table name
- `record_id` (query, required, string) — Record ID
Returns:
- `200` Success: `application/json` object{success?: boolean, history?: array<object>}

### `GET /shops/{SHOP_ID}/crm/{TABLE_NAME}/records` — Data of table
Does: Get records from a CRM table
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `TABLE_NAME` (path, required, string) — Table name
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `view_id` (query, optional, string) — CRM view ID
- `filter` (query, optional, string) — JSON filter for CRM records. URL-encode this value when calling the API.
Returns:
- `200` Success: `application/json` object{data?: object{entries?: array<object>}}

### `POST /shops/{SHOP_ID}/crm/{TABLE_NAME}/records` — Create record
Does: Create a new record in a CRM table
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `TABLE_NAME` (path, required, string) — Table name
- body (required): `application/json` object{record*: object{[key]: value}}
Returns:
- `200` Success: `application/json` object{success?: boolean, data?: object{record?: object}}

### `PUT /shops/{SHOP_ID}/crm/{TABLE_NAME}/records` — Update record
Does: Update a record in a CRM table
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `TABLE_NAME` (path, required, string) — Table name
- body (required): `application/json` object{record*: object{[key]: value}}
Returns:
- `200` Success: `application/json` object{success?: boolean, data?: object{record?: object}}

## Call Later

### `GET /shops/{SHOP_ID}/order_call_laters` — List of call later and remind
Does: Get list of call later and remind
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page_number` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `key` (query, optional, string) — Key
- `status` (query, optional, integer enum=[-1, 0, 3, 1, 2, 7]) — Status
Returns:
- `200` Success: `application/json` object{data?: array<CallLater>, key?: string, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/order_call_laters` — Create call later and remind
Does: Create call later and remind
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{order_call_later*: object{status?: integer, need_notify_users?: array<string>, notice_created?: string, needs_call_at*: string, phone_number*: string, order_ids?: array<string>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Combo

### `GET /shops/{SHOP_ID}/combo_products` — Combo list
Does: Get list of combo products
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `POST /shops/{SHOP_ID}/combo_products` — Create combo
Does: Create combo product
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{combo_product*: object{name*: string, currency?: string, start_time?: integer, end_time?: integer, order_sources?: array<object>, order_types*: array<string enum=['all', 'online', 'offline']>, livestream_manager_ids?: array<string>, is_value_combo*: boolean, value_combo?: integer, is_use_percent*: boolean, discount_amount?: integer, discount_by_percent?: integer, max_discount_by_percent?: integer, is_free_shipping?: boolean, bonus_products?: array<object>, is_variation*: boolean, variations?: array<object>, is_categories?: boolean, categories?: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Customer

### `GET /shops/{SHOP_ID}/customer_levels` — Customer level list
Does: Get list of customer levels
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `search` (query, optional, string) — Customer level name
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/customers` — Customer list
Does: Get list of customers
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page_size` (query, optional, integer) — Page size
- `page_number` (query, optional, integer) — Page number
- `search` (query, optional, string) — Search keyword
- `start_time_inserted_at` (query, optional, integer) — Start time inserted
- `end_time_inserted_at` (query, optional, integer) — End time inserted
- `start_time_updated_at` (query, optional, integer) — Start time updated
- `end_time_updated_at` (query, optional, integer) — End time updated
- `customer_ids` (query, optional, string) — Customer IDs (comma-separated)
- `selectedLevel[]` (query, optional, array<string>) — Customer level IDs
Returns:
- `200` Success: `application/json` object{data?: array<Customer>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/customers` — Create customer
Does: Create customer
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{name*: string, phoneNumber*: string, createType?: string, dateOfBirth?: string, last_order_at?: integer, shop_customer_address?: array<object>}
Returns:
- `200` Success: `application/json` object{data?: Customer, success?: boolean}

### `GET /shops/{SHOP_ID}/customers/point_logs` — Customer reward point history
Does: Get reward point history for a customer
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `shop_customer_id` (query, required, string) — Customer ID
- `page_size` (query, optional, integer) — Page size
- `page_number` (query, optional, integer) — Page number
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `GET /shops/{SHOP_ID}/customers/{CUSTOMER_ID}` — Customer detail
Does: Get detail information of a customer
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `CUSTOMER_ID` (path, required, string) — Customer ID
Returns:
- `200` Success: `application/json` object{data?: Customer, success?: boolean}

### `PUT /shops/{SHOP_ID}/customers/{CUSTOMER_ID}` — Update customer
Does: Update customer
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `CUSTOMER_ID` (path, required, string) — Customer ID
- body (required): `application/json` object{customer*: Customer}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `POST /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/create_note` — Add note
Does: Add a note to customer
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `CUSTOMER_ID` (path, required, string) — Customer ID
- body (required): `application/json` object{conversation_id?: string, page_id?: string, message?: string, images?: array<object>, order_id?: integer}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `GET /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/load_customer_notes` — List of notes
Does: Get list of customer notes
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `CUSTOMER_ID` (path, required, string) — Customer ID
Returns:
- `200` Success: `application/json` object{customer_notes?: array<object>}

### `POST /shops/{SHOP_ID}/promotion_advance/create_multi` — Create promotions by customer
Does: Create promotions for specific customers
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{promotion_advance*: object{promotion*: object, shop_customer_ids*: array<string>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Debt

### `GET /shops/{SHOP_ID}/debt` — List of debt
Does: Get list of debts
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `status` (query, optional, integer enum=[-1, 0, 1, 2]) — Status
- `shop_customer_id` (query, optional, string) — Customer ID
Returns:
- `200` Success: `application/json` object{data?: array<Debt>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer, sum?: integer}

## E-Invoice

### `GET /shops/{SHOP_ID}/list_einvoices/` — List of e-invoices
Does: Get list of e-invoices
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `account_id` (query, optional, string) — Account ID
- `marketplace_id` (query, optional, string) — Marketplace ID
- `name` (query, optional, string) — Account name
- `startDate` (query, optional, integer) — Start of creation time range (unix timestamp)
- `endDate` (query, optional, integer) — End of creation time range (unix timestamp)
- `startDateRelease` (query, optional, integer) — Start of release time range (unix timestamp)
- `endDateRelease` (query, optional, integer) — End of release time range (unix timestamp)
Returns:
- `200` Success: `application/json` EInvoice

## Employee

### `GET /shops/{SHOP_ID}/users` — Employee list
Does: Get list of employees
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

## Export

### `GET /shops/{SHOP_ID}/export` — List of exports
Does: Get list of exports
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `status` (query, optional, integer enum=[-1, 0, 1, 2]) — Status
- `type` (query, optional, integer enum=[0, 1]) — Type of export
Returns:
- `200` Success: `application/json` object{data?: array<Export>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/export` — Create export
Does: Create export
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{export_list*: object{note?: string, supplier_products_id?: integer, tags?: array<integer>, status*: integer enum=[0, 1, 2], type?: integer enum=[0, 1], shop_id?: integer, warehouse_id*: string, change_inserted_at?: boolean, inserted_at?: integer, images?: array<string>, export_items*: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `PUT /shops/{SHOP_ID}/export` — Update export
Does: Update export
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `EXPORT_ID` (path, required, string) — Export ID
- body (required): `application/json` object{export_list*: object{images?: array<string>, inserted_at?: integer, note?: string, status?: integer enum=[0, 1, 2], supplier_products_id?: integer, tags?: array<integer>, type?: integer enum=[0, 1], export_items?: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Livestream

### `GET /shops/{SHOP_ID}/livestream_manager` — List of livestream sessions
Does: Get list of livestream sessions
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
Returns:
- `200` Success: `application/json` LivestreamManager

## Order

### `GET /shops/{SHOP_ID}/bank_payments` — List of payment methods
Does: Get list of payment methods
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/order_source` — List of order sources
Does: Get list of order sources
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/orders` — List of orders
Does: Get list of orders. Get information of specific order
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page_size` (query, optional, integer) — Page size
- `page_number` (query, optional, integer) — Page number
- `search` (query, optional, string) — Phone number, name of customer, note, ....
- `filter_status[]` (query, optional, array<integer>) — Order status
- `include_removed` (query, optional, integer) — Include removed orders
- `updateStatus` (query, optional, string enum=['inserted_at', 'updated_at', 'partner_inserted_at', 'paid_at', 'estimate_delivery_date', 'picked_up_at', 'first_delivery_at', 'transfer_proof', 'time_assign_seller', 'time_assign_care', 'time_assign_marketer', '-1', '0', '11', '20', '1', '12', '13', '8', '9', '2', '3', '16', '4', '15', '5']) — Filter orders by time
- `startDateTime` (query, optional, integer) — Start date (unix timestamp)
- `endDateTime` (query, optional, integer) — End date (unix timestamp)
- `option_sort` (query, optional, string enum=['inserted_at_desc', 'inserted_at_asc', 'last_updated_order_desc', 'last_updated_order_asc', 'last_update_status_at_desc', 'last_update_status_at_asc', 'order_valuation_desc', 'order_valuation_asc', 'product_quantity_desc', 'product_quantity_asc', 'product_name_desc', 'product_name_asc', 'sub_status_sort_desc', 'sub_status_sort_asc', 'first_undeliverable_at_desc', 'first_undeliverable_at_asc', 'customer_sort_desc', 'customer_sort_asc', 'estimate_delivery_date_desc', 'estimate_delivery_date_asc', 'order_source_desc', 'order_source_asc']) — Orders sequence
- `fields[]` (query, optional, array<string>) — Response fields
- `partner_id[]` (query, optional, array<integer>) — Shipping partner ID on Pancake system
- `shop_partner_account` (query, optional, integer) — Filter by shipping account ID connected to the shop
- `customer_id` (query, optional, string) — Customer ID
- `order_sources[]` (query, optional, array<array<string>>) — Order sources. Format: [[order_source_id, account_id], ...] Example: [["-1", "314"], ["-3"]]
- `is_filter_exclude_source` (query, optional, boolean) — Exclude order source
- `ad_ids[]` (query, optional, array<string>) — Advertising IDs
- `project_ids` (query, optional, integer) — Project ID
- `extra_fields[]` (query, optional, array<string>) — Extra fields
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/orders` — Create order
Does: Create order
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{id?: integer, system_id?: integer, shop_id*: integer, inserted_at?: string, updated_at?: string, status?: integer enum=[0, 17, 11, 12, 13, 20, 1, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7], status_name?: string, bill_full_name?: string, bill_phone_number?: string, bill_email?: string, conversation_id?: string, page_id?: string, post_id?: string, ad_id?: string, shipping_fee?: integer, partner_fee?: integer, fee_marketplace?: integer, customer_pay_fee?: boolean, is_free_shipping?: boolean, is_livestream?: boolean, is_live_shopping?: boolean, is_smc?: boolean, received_at_shop?: boolean, total_discount?: integer, note?: string, note_print?: string, returned_reason?: integer, sub_status?: integer, warehouse_id?: string, warehouse_info?: object{name?: string, phone_number?: string, full_address?: string, address?: string, province_id?: string, district_id?: string, commune_id?: string, affiliate_id?: string, ffm_id?: string, has_snappy_service?: boolean, custom_id?: string}, creator_id?: string, creator?: object{id?: string, fb_id?: string, name?: string, avatar_url?: string}, items?: array<object>, partner?: object{partner_id?: integer, cod?: integer, extend_code?: string, total_fee?: integer, updated_at?: string, delivery_name?: string, delivery_tel?: string, picked_up_at?: string, sort_code?: string, paid_at?: string, system_created?: boolean, extend_update?: array<object>, partner_status?: string, partner_name?: string, first_delivery_at?: string, order_number_vtp?: string, printed_form?: object}, shipping_address?: ShippingAddress, payment_purchase_histories?: array<object>, tags?: array<object>, marketer?: object{id?: string, name?: string, email?: string, phone_number?: string, fb_id?: string, avatar_url?: string}, pke_mkter?: string, activated_combo_products?: object{combo_product_id?: integer, quantity_combo_activated?: integer, combo_product_info?: object}, activated_promotion_advances?: array<object>, invoice_info_list?: array<object>, reports_by_phone?: object{order_fail?: integer, order_success?: integer, warning?: integer}, tracking_link?: string, ads_source?: string, bank_payments?: object{}, shopify_order_id?: string, shopify_abandon_checkout_id?: integer, is_abandoned_order?: boolean, cod?: integer, cash?: integer, account?: integer, account_name?: string, advanced_platform_fee?: object{ads_top_up?: integer, affiliate_commission?: integer, diff_shipping_fee?: integer, marketplace_voucher?: integer, payment_fee?: integer, platform_commission?: integer, seller_transaction_fee?: integer, service_fee?: integer, sfp_service_fee?: integer}, printing_count?: integer, money_to_collect?: integer, marketplace_id?: string enum=['-2', '-3', '-4', '-9', '-16', '-17', '-20', '-25', '-27', '-28'], total_price?: integer, shop_customer_address_id?: string, customer?: object{fb_id?: string, id?: string, name?: string, page_id?: string}, total_quantity?: integer, time_assign_marketer?: string, p_utm_source?: string, p_utm_medium?: string, p_utm_campaign?: string, p_utm_term?: string, p_utm_content?: string, p_utm_id?: string, utm_affiliate?: string, link?: string, status_history?: array<object>, duplicated_phone?: boolean, order_currency?: string, charged_by_vnpay?: integer, charged_by_qrpay?: integer, custom_id?: string, last_editor?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, last_editor_id?: string, charged_by_momo?: integer, prepaid_by_point?: object{money?: integer, point?: integer}, bank_transfer_images?: array<string>, transfer_money?: integer, lock_order_by_user?: string, assigning_care?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, assigning_care_id?: string, time_assign_care?: string, assigning_seller?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, einvoices?: array<EInvoice>, charged_by_card?: integer, estimate_delivery_date?: string, order_sources?: string, charged_by_fundiin?: integer, surcharge?: integer, is_linked_partner?: boolean, call_laters?: array<object>, last_update_status_at?: string, discount_by_customer_level?: integer, viewing?: array<object>, additional_info?: object{service_partner?: string enum=['instant'], delivery_deadline?: string}, order_returned_ids?: string, cost_surcharge?: integer, time_send_partner?: string, charged_by_kredivo?: integer, discount?: integer, histories?: array<object>, duplicated_customer?: boolean, customer_referral_code?: object{active?: string, customer_id?: string, discount?: string, format?: string, free_products_priced_between_approx?: object, is_percent?: string, only_customers_with_level_will_have_referral_code?: string, referral_code?: string, reward_points_for_old_customers?: object, shop_customer_id?: string}, tax?: integer, is_from_ecommerce?: boolean, note_image?: array<string>, shopify_draft_order_id?: string, display_id?: integer, shop_partner_id?: integer, is_locked?: boolean, merge_order?: boolean}
Returns:
- `200` Success: `application/json` object{id?: integer, system_id?: integer, shop_id?: integer, inserted_at?: string, updated_at?: string, status?: integer enum=[0, 17, 11, 12, 13, 20, 1, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7], status_name?: string, bill_full_name?: string, bill_phone_number?: string, bill_email?: string, conversation_id?: string, page_id?: string, post_id?: string, ad_id?: string, shipping_fee?: integer, partner_fee?: integer, fee_marketplace?: integer, customer_pay_fee?: boolean, is_free_shipping?: boolean, is_livestream?: boolean, is_live_shopping?: boolean, is_smc?: boolean, received_at_shop?: boolean, total_discount?: integer, note?: string, note_print?: string, returned_reason?: integer, sub_status?: integer, warehouse_id?: string, warehouse_info?: object{name?: string, phone_number?: string, full_address?: string, address?: string, province_id?: string, district_id?: string, commune_id?: string, affiliate_id?: string, ffm_id?: string, has_snappy_service?: boolean, custom_id?: string}, creator_id?: string, creator?: object{id?: string, fb_id?: string, name?: string, avatar_url?: string}, items?: array<object>, partner?: object{partner_id?: integer, cod?: integer, extend_code?: string, total_fee?: integer, updated_at?: string, delivery_name?: string, delivery_tel?: string, picked_up_at?: string, sort_code?: string, paid_at?: string, system_created?: boolean, extend_update?: array<object>, partner_status?: string, partner_name?: string, first_delivery_at?: string, order_number_vtp?: string, printed_form?: object}, shipping_address?: ShippingAddress, payment_purchase_histories?: array<object>, tags?: array<object>, marketer?: object{id?: string, name?: string, email?: string, phone_number?: string, fb_id?: string, avatar_url?: string}, pke_mkter?: string, activated_combo_products?: object{combo_product_id?: integer, quantity_combo_activated?: integer, combo_product_info?: object}, activated_promotion_advances?: array<object>, invoice_info_list?: array<object>, reports_by_phone?: object{order_fail?: integer, order_success?: integer, warning?: integer}, tracking_link?: string, ads_source?: string, bank_payments?: object{}, shopify_order_id?: string, shopify_abandon_checkout_id?: integer, is_abandoned_order?: boolean, cod?: integer, cash?: integer, account?: integer, account_name?: string, advanced_platform_fee?: object{ads_top_up?: integer, affiliate_commission?: integer, diff_shipping_fee?: integer, marketplace_voucher?: integer, payment_fee?: integer, platform_commission?: integer, seller_transaction_fee?: integer, service_fee?: integer, sfp_service_fee?: integer}, printing_count?: integer, money_to_collect?: integer, marketplace_id?: string enum=['-2', '-3', '-4', '-9', '-16', '-17', '-20', '-25', '-27', '-28'], total_price?: integer, shop_customer_address_id?: string, customer?: object{fb_id?: string, id?: string, name?: string, page_id?: string}, total_quantity?: integer, time_assign_marketer?: string, p_utm_source?: string, p_utm_medium?: string, p_utm_campaign?: string, p_utm_term?: string, p_utm_content?: string, p_utm_id?: string, utm_affiliate?: string, link?: string, status_history?: array<object>, duplicated_phone?: boolean, order_currency?: string, charged_by_vnpay?: integer, charged_by_qrpay?: integer, custom_id?: string, last_editor?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, last_editor_id?: string, charged_by_momo?: integer, prepaid_by_point?: object{money?: integer, point?: integer}, bank_transfer_images?: array<string>, transfer_money?: integer, lock_order_by_user?: string, assigning_care?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, assigning_care_id?: string, time_assign_care?: string, assigning_seller?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, einvoices?: array<EInvoice>, charged_by_card?: integer, estimate_delivery_date?: string, order_sources?: string, charged_by_fundiin?: integer, surcharge?: integer, is_linked_partner?: boolean, call_laters?: array<object>, last_update_status_at?: string, discount_by_customer_level?: integer, viewing?: array<object>, additional_info?: object{service_partner?: string enum=['instant'], delivery_deadline?: string}, order_returned_ids?: string, cost_surcharge?: integer, time_send_partner?: string, charged_by_kredivo?: integer, discount?: integer, histories?: array<object>, duplicated_customer?: boolean, customer_referral_code?: object{active?: string, customer_id?: string, discount?: string, format?: string, free_products_priced_between_approx?: object, is_percent?: string, only_customers_with_level_will_have_referral_code?: string, referral_code?: string, reward_points_for_old_customers?: object, shop_customer_id?: string}, tax?: integer, is_from_ecommerce?: boolean, note_image?: array<string>, shopify_draft_order_id?: string, display_id?: integer, shop_partner_id?: integer, is_locked?: boolean, merge_order?: boolean}

### `POST /shops/{SHOP_ID}/orders/arrange_shipment` — Prepare order shipment
Does: Prepare order shipment
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{order_id*: string, pickup_shift?: string enum=['closest', 'farthest'], pickup_method?: string enum=['pick_up', 'drop_off']}
Returns:
- `200` Success: `application/json` object{message?: string, success?: boolean}

### `POST /shops/{SHOP_ID}/orders/get_promotion_advance_active` — List of advanced promotions of order
Does: Get list of advanced promotions that can be applied to an order
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{order_id*: string} | object{order*: object{shop_id*: integer, received_at_shop?: boolean, warehouse_id?: string, order_currency?: string, order_sources?: integer, customer?: object, items*: array<object>}}
Returns:
- `200` Success: `application/json` object{id?: integer, system_id?: integer, shop_id?: integer, inserted_at?: string, updated_at?: string, status?: integer enum=[0, 17, 11, 12, 13, 20, 1, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7], status_name?: string, bill_full_name?: string, bill_phone_number?: string, bill_email?: string, conversation_id?: string, page_id?: string, post_id?: string, ad_id?: string, shipping_fee?: integer, partner_fee?: integer, fee_marketplace?: integer, customer_pay_fee?: boolean, is_free_shipping?: boolean, is_livestream?: boolean, is_live_shopping?: boolean, is_smc?: boolean, received_at_shop?: boolean, total_discount?: integer, note?: string, note_print?: string, returned_reason?: integer, sub_status?: integer, warehouse_id?: string, warehouse_info?: object{name?: string, phone_number?: string, full_address?: string, address?: string, province_id?: string, district_id?: string, commune_id?: string, affiliate_id?: string, ffm_id?: string, has_snappy_service?: boolean, custom_id?: string}, creator_id?: string, creator?: object{id?: string, fb_id?: string, name?: string, avatar_url?: string}, items?: array<object>, partner?: object{partner_id?: integer, cod?: integer, extend_code?: string, total_fee?: integer, updated_at?: string, delivery_name?: string, delivery_tel?: string, picked_up_at?: string, sort_code?: string, paid_at?: string, system_created?: boolean, extend_update?: array<object>, partner_status?: string, partner_name?: string, first_delivery_at?: string, order_number_vtp?: string, printed_form?: object}, shipping_address?: ShippingAddress, payment_purchase_histories?: array<object>, tags?: array<object>, marketer?: object{id?: string, name?: string, email?: string, phone_number?: string, fb_id?: string, avatar_url?: string}, pke_mkter?: string, activated_combo_products?: object{combo_product_id?: integer, quantity_combo_activated?: integer, combo_product_info?: object}, activated_promotion_advances?: array<object>, invoice_info_list?: array<object>, reports_by_phone?: object{order_fail?: integer, order_success?: integer, warning?: integer}, tracking_link?: string, ads_source?: string, bank_payments?: object{}, shopify_order_id?: string, shopify_abandon_checkout_id?: integer, is_abandoned_order?: boolean, cod?: integer, cash?: integer, account?: integer, account_name?: string, advanced_platform_fee?: object{ads_top_up?: integer, affiliate_commission?: integer, diff_shipping_fee?: integer, marketplace_voucher?: integer, payment_fee?: integer, platform_commission?: integer, seller_transaction_fee?: integer, service_fee?: integer, sfp_service_fee?: integer}, printing_count?: integer, money_to_collect?: integer, marketplace_id?: string enum=['-2', '-3', '-4', '-9', '-16', '-17', '-20', '-25', '-27', '-28'], total_price?: integer, shop_customer_address_id?: string, customer?: object{fb_id?: string, id?: string, name?: string, page_id?: string}, total_quantity?: integer, time_assign_marketer?: string, p_utm_source?: string, p_utm_medium?: string, p_utm_campaign?: string, p_utm_term?: string, p_utm_content?: string, p_utm_id?: string, utm_affiliate?: string, link?: string, status_history?: array<object>, duplicated_phone?: boolean, order_currency?: string, charged_by_vnpay?: integer, charged_by_qrpay?: integer, custom_id?: string, last_editor?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, last_editor_id?: string, charged_by_momo?: integer, prepaid_by_point?: object{money?: integer, point?: integer}, bank_transfer_images?: array<string>, transfer_money?: integer, lock_order_by_user?: string, assigning_care?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, assigning_care_id?: string, time_assign_care?: string, assigning_seller?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, einvoices?: array<EInvoice>, charged_by_card?: integer, estimate_delivery_date?: string, order_sources?: string, charged_by_fundiin?: integer, surcharge?: integer, is_linked_partner?: boolean, call_laters?: array<object>, last_update_status_at?: string, discount_by_customer_level?: integer, viewing?: array<object>, additional_info?: object{service_partner?: string enum=['instant'], delivery_deadline?: string}, order_returned_ids?: string, cost_surcharge?: integer, time_send_partner?: string, charged_by_kredivo?: integer, discount?: integer, histories?: array<object>, duplicated_customer?: boolean, customer_referral_code?: object{active?: string, customer_id?: string, discount?: string, format?: string, free_products_priced_between_approx?: object, is_percent?: string, only_customers_with_level_will_have_referral_code?: string, referral_code?: string, reward_points_for_old_customers?: object, shop_customer_id?: string}, tax?: integer, is_from_ecommerce?: boolean, note_image?: array<string>, shopify_draft_order_id?: string, display_id?: integer, shop_partner_id?: integer, is_locked?: boolean, merge_order?: boolean}

### `POST /shops/{SHOP_ID}/orders/get_tracking_url` — Get order confirm link
Does: Get order confirm link
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{system_id*: integer}
Returns:
- `200` Success: `application/json` object{url?: string, success?: boolean}

### `GET /shops/{SHOP_ID}/orders/tags` — List of order tags
Does: Get list of order tags
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/orders/{ORDER_ID}` — Get order information
Does: Get order information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `ORDER_ID` (path, required, string) — Order ID
Returns:
- `200` Success: `application/json` object{id?: integer, system_id?: integer, shop_id?: integer, inserted_at?: string, updated_at?: string, status?: integer enum=[0, 17, 11, 12, 13, 20, 1, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7], status_name?: string, bill_full_name?: string, bill_phone_number?: string, bill_email?: string, conversation_id?: string, page_id?: string, post_id?: string, ad_id?: string, shipping_fee?: integer, partner_fee?: integer, fee_marketplace?: integer, customer_pay_fee?: boolean, is_free_shipping?: boolean, is_livestream?: boolean, is_live_shopping?: boolean, is_smc?: boolean, received_at_shop?: boolean, total_discount?: integer, note?: string, note_print?: string, returned_reason?: integer, sub_status?: integer, warehouse_id?: string, warehouse_info?: object{name?: string, phone_number?: string, full_address?: string, address?: string, province_id?: string, district_id?: string, commune_id?: string, affiliate_id?: string, ffm_id?: string, has_snappy_service?: boolean, custom_id?: string}, creator_id?: string, creator?: object{id?: string, fb_id?: string, name?: string, avatar_url?: string}, items?: array<object>, partner?: object{partner_id?: integer, cod?: integer, extend_code?: string, total_fee?: integer, updated_at?: string, delivery_name?: string, delivery_tel?: string, picked_up_at?: string, sort_code?: string, paid_at?: string, system_created?: boolean, extend_update?: array<object>, partner_status?: string, partner_name?: string, first_delivery_at?: string, order_number_vtp?: string, printed_form?: object}, shipping_address?: ShippingAddress, payment_purchase_histories?: array<object>, tags?: array<object>, marketer?: object{id?: string, name?: string, email?: string, phone_number?: string, fb_id?: string, avatar_url?: string}, pke_mkter?: string, activated_combo_products?: object{combo_product_id?: integer, quantity_combo_activated?: integer, combo_product_info?: object}, activated_promotion_advances?: array<object>, invoice_info_list?: array<object>, reports_by_phone?: object{order_fail?: integer, order_success?: integer, warning?: integer}, tracking_link?: string, ads_source?: string, bank_payments?: object{}, shopify_order_id?: string, shopify_abandon_checkout_id?: integer, is_abandoned_order?: boolean, cod?: integer, cash?: integer, account?: integer, account_name?: string, advanced_platform_fee?: object{ads_top_up?: integer, affiliate_commission?: integer, diff_shipping_fee?: integer, marketplace_voucher?: integer, payment_fee?: integer, platform_commission?: integer, seller_transaction_fee?: integer, service_fee?: integer, sfp_service_fee?: integer}, printing_count?: integer, money_to_collect?: integer, marketplace_id?: string enum=['-2', '-3', '-4', '-9', '-16', '-17', '-20', '-25', '-27', '-28'], total_price?: integer, shop_customer_address_id?: string, customer?: object{fb_id?: string, id?: string, name?: string, page_id?: string}, total_quantity?: integer, time_assign_marketer?: string, p_utm_source?: string, p_utm_medium?: string, p_utm_campaign?: string, p_utm_term?: string, p_utm_content?: string, p_utm_id?: string, utm_affiliate?: string, link?: string, status_history?: array<object>, duplicated_phone?: boolean, order_currency?: string, charged_by_vnpay?: integer, charged_by_qrpay?: integer, custom_id?: string, last_editor?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, last_editor_id?: string, charged_by_momo?: integer, prepaid_by_point?: object{money?: integer, point?: integer}, bank_transfer_images?: array<string>, transfer_money?: integer, lock_order_by_user?: string, assigning_care?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, assigning_care_id?: string, time_assign_care?: string, assigning_seller?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, einvoices?: array<EInvoice>, charged_by_card?: integer, estimate_delivery_date?: string, order_sources?: string, charged_by_fundiin?: integer, surcharge?: integer, is_linked_partner?: boolean, call_laters?: array<object>, last_update_status_at?: string, discount_by_customer_level?: integer, viewing?: array<object>, additional_info?: object{service_partner?: string enum=['instant'], delivery_deadline?: string}, order_returned_ids?: string, cost_surcharge?: integer, time_send_partner?: string, charged_by_kredivo?: integer, discount?: integer, histories?: array<object>, duplicated_customer?: boolean, customer_referral_code?: object{active?: string, customer_id?: string, discount?: string, format?: string, free_products_priced_between_approx?: object, is_percent?: string, only_customers_with_level_will_have_referral_code?: string, referral_code?: string, reward_points_for_old_customers?: object, shop_customer_id?: string}, tax?: integer, is_from_ecommerce?: boolean, note_image?: array<string>, shopify_draft_order_id?: string, display_id?: integer, shop_partner_id?: integer, is_locked?: boolean, merge_order?: boolean}

### `PUT /shops/{SHOP_ID}/orders/{ORDER_ID}` — Update order
Does: Update order
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `ORDER_ID` (path, required, string) — Order ID
- body (required): `application/json` object{id?: integer, system_id?: integer, shop_id?: integer, inserted_at?: string, updated_at?: string, status?: integer enum=[0, 17, 11, 12, 13, 20, 1, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7], status_name?: string, bill_full_name?: string, bill_phone_number?: string, bill_email?: string, conversation_id?: string, page_id?: string, post_id?: string, ad_id?: string, shipping_fee?: integer, partner_fee?: integer, fee_marketplace?: integer, customer_pay_fee?: boolean, is_free_shipping?: boolean, is_livestream?: boolean, is_live_shopping?: boolean, is_smc?: boolean, received_at_shop?: boolean, total_discount?: integer, note?: string, note_print?: string, returned_reason?: integer, sub_status?: integer, warehouse_id?: string, warehouse_info?: object{name?: string, phone_number?: string, full_address?: string, address?: string, province_id?: string, district_id?: string, commune_id?: string, affiliate_id?: string, ffm_id?: string, has_snappy_service?: boolean, custom_id?: string}, creator_id?: string, creator?: object{id?: string, fb_id?: string, name?: string, avatar_url?: string}, items?: array<object>, partner?: object{partner_id?: integer, cod?: integer, extend_code?: string, total_fee?: integer, updated_at?: string, delivery_name?: string, delivery_tel?: string, picked_up_at?: string, sort_code?: string, paid_at?: string, system_created?: boolean, extend_update?: array<object>, partner_status?: string, partner_name?: string, first_delivery_at?: string, order_number_vtp?: string, printed_form?: object}, shipping_address?: ShippingAddress, payment_purchase_histories?: array<object>, tags?: array<object>, marketer?: object{id?: string, name?: string, email?: string, phone_number?: string, fb_id?: string, avatar_url?: string}, pke_mkter?: string, activated_combo_products?: object{combo_product_id?: integer, quantity_combo_activated?: integer, combo_product_info?: object}, activated_promotion_advances?: array<object>, invoice_info_list?: array<object>, reports_by_phone?: object{order_fail?: integer, order_success?: integer, warning?: integer}, tracking_link?: string, ads_source?: string, bank_payments?: object{}, shopify_order_id?: string, shopify_abandon_checkout_id?: integer, is_abandoned_order?: boolean, cod?: integer, cash?: integer, account?: integer, account_name?: string, advanced_platform_fee?: object{ads_top_up?: integer, affiliate_commission?: integer, diff_shipping_fee?: integer, marketplace_voucher?: integer, payment_fee?: integer, platform_commission?: integer, seller_transaction_fee?: integer, service_fee?: integer, sfp_service_fee?: integer}, printing_count?: integer, money_to_collect?: integer, marketplace_id?: string enum=['-2', '-3', '-4', '-9', '-16', '-17', '-20', '-25', '-27', '-28'], total_price?: integer, shop_customer_address_id?: string, customer?: object{fb_id?: string, id?: string, name?: string, page_id?: string}, total_quantity?: integer, time_assign_marketer?: string, p_utm_source?: string, p_utm_medium?: string, p_utm_campaign?: string, p_utm_term?: string, p_utm_content?: string, p_utm_id?: string, utm_affiliate?: string, link?: string, status_history?: array<object>, duplicated_phone?: boolean, order_currency?: string, charged_by_vnpay?: integer, charged_by_qrpay?: integer, custom_id?: string, last_editor?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, last_editor_id?: string, charged_by_momo?: integer, prepaid_by_point?: object{money?: integer, point?: integer}, bank_transfer_images?: array<string>, transfer_money?: integer, lock_order_by_user?: string, assigning_care?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, assigning_care_id?: string, time_assign_care?: string, assigning_seller?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, einvoices?: array<EInvoice>, charged_by_card?: integer, estimate_delivery_date?: string, order_sources?: string, charged_by_fundiin?: integer, surcharge?: integer, is_linked_partner?: boolean, call_laters?: array<object>, last_update_status_at?: string, discount_by_customer_level?: integer, viewing?: array<object>, additional_info?: object{service_partner?: string enum=['instant'], delivery_deadline?: string}, order_returned_ids?: string, cost_surcharge?: integer, time_send_partner?: string, charged_by_kredivo?: integer, discount?: integer, histories?: array<object>, duplicated_customer?: boolean, customer_referral_code?: object{active?: string, customer_id?: string, discount?: string, format?: string, free_products_priced_between_approx?: object, is_percent?: string, only_customers_with_level_will_have_referral_code?: string, referral_code?: string, reward_points_for_old_customers?: object, shop_customer_id?: string}, tax?: integer, is_from_ecommerce?: boolean, note_image?: array<string>, shopify_draft_order_id?: string, display_id?: integer, shop_partner_id?: integer, is_locked?: boolean, merge_order?: boolean}
Returns:
- `200` Success: `application/json` object{id?: integer, system_id?: integer, shop_id?: integer, inserted_at?: string, updated_at?: string, status?: integer enum=[0, 17, 11, 12, 13, 20, 1, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7], status_name?: string, bill_full_name?: string, bill_phone_number?: string, bill_email?: string, conversation_id?: string, page_id?: string, post_id?: string, ad_id?: string, shipping_fee?: integer, partner_fee?: integer, fee_marketplace?: integer, customer_pay_fee?: boolean, is_free_shipping?: boolean, is_livestream?: boolean, is_live_shopping?: boolean, is_smc?: boolean, received_at_shop?: boolean, total_discount?: integer, note?: string, note_print?: string, returned_reason?: integer, sub_status?: integer, warehouse_id?: string, warehouse_info?: object{name?: string, phone_number?: string, full_address?: string, address?: string, province_id?: string, district_id?: string, commune_id?: string, affiliate_id?: string, ffm_id?: string, has_snappy_service?: boolean, custom_id?: string}, creator_id?: string, creator?: object{id?: string, fb_id?: string, name?: string, avatar_url?: string}, items?: array<object>, partner?: object{partner_id?: integer, cod?: integer, extend_code?: string, total_fee?: integer, updated_at?: string, delivery_name?: string, delivery_tel?: string, picked_up_at?: string, sort_code?: string, paid_at?: string, system_created?: boolean, extend_update?: array<object>, partner_status?: string, partner_name?: string, first_delivery_at?: string, order_number_vtp?: string, printed_form?: object}, shipping_address?: ShippingAddress, payment_purchase_histories?: array<object>, tags?: array<object>, marketer?: object{id?: string, name?: string, email?: string, phone_number?: string, fb_id?: string, avatar_url?: string}, pke_mkter?: string, activated_combo_products?: object{combo_product_id?: integer, quantity_combo_activated?: integer, combo_product_info?: object}, activated_promotion_advances?: array<object>, invoice_info_list?: array<object>, reports_by_phone?: object{order_fail?: integer, order_success?: integer, warning?: integer}, tracking_link?: string, ads_source?: string, bank_payments?: object{}, shopify_order_id?: string, shopify_abandon_checkout_id?: integer, is_abandoned_order?: boolean, cod?: integer, cash?: integer, account?: integer, account_name?: string, advanced_platform_fee?: object{ads_top_up?: integer, affiliate_commission?: integer, diff_shipping_fee?: integer, marketplace_voucher?: integer, payment_fee?: integer, platform_commission?: integer, seller_transaction_fee?: integer, service_fee?: integer, sfp_service_fee?: integer}, printing_count?: integer, money_to_collect?: integer, marketplace_id?: string enum=['-2', '-3', '-4', '-9', '-16', '-17', '-20', '-25', '-27', '-28'], total_price?: integer, shop_customer_address_id?: string, customer?: object{fb_id?: string, id?: string, name?: string, page_id?: string}, total_quantity?: integer, time_assign_marketer?: string, p_utm_source?: string, p_utm_medium?: string, p_utm_campaign?: string, p_utm_term?: string, p_utm_content?: string, p_utm_id?: string, utm_affiliate?: string, link?: string, status_history?: array<object>, duplicated_phone?: boolean, order_currency?: string, charged_by_vnpay?: integer, charged_by_qrpay?: integer, custom_id?: string, last_editor?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, last_editor_id?: string, charged_by_momo?: integer, prepaid_by_point?: object{money?: integer, point?: integer}, bank_transfer_images?: array<string>, transfer_money?: integer, lock_order_by_user?: string, assigning_care?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, assigning_care_id?: string, time_assign_care?: string, assigning_seller?: object{id?: string, fb_id?: string, name?: string, email?: string, avatar_url?: string, phone_number?: string}, einvoices?: array<EInvoice>, charged_by_card?: integer, estimate_delivery_date?: string, order_sources?: string, charged_by_fundiin?: integer, surcharge?: integer, is_linked_partner?: boolean, call_laters?: array<object>, last_update_status_at?: string, discount_by_customer_level?: integer, viewing?: array<object>, additional_info?: object{service_partner?: string enum=['instant'], delivery_deadline?: string}, order_returned_ids?: string, cost_surcharge?: integer, time_send_partner?: string, charged_by_kredivo?: integer, discount?: integer, histories?: array<object>, duplicated_customer?: boolean, customer_referral_code?: object{active?: string, customer_id?: string, discount?: string, format?: string, free_products_priced_between_approx?: object, is_percent?: string, only_customers_with_level_will_have_referral_code?: string, referral_code?: string, reward_points_for_old_customers?: object, shop_customer_id?: string}, tax?: integer, is_from_ecommerce?: boolean, note_image?: array<string>, shopify_draft_order_id?: string, display_id?: integer, shop_partner_id?: integer, is_locked?: boolean, merge_order?: boolean}

### `GET /shops/{SHOP_ID}/orders/{ORDER_ID}/messages` — Get order conversation messages
Does: Resolves the conversation associated with the order and returns messages from the entire conversation. Messages in each response are ordered chronologically (oldest to newest). Pagination follows the Pancake web application semantics: - Omit `current_count` or set it to `0` to load up to 25 of the newest records, rendered in chronological order. - To load older records, set `current_count` to the total number of messages already loaded. After the first response use `25`; if the next response contains 30 messages, use `55`, and continue in the same way. - Calls with a positive `current_count` return up to 30 older messages. A valid order without an associated conversation returns `{"success":true,"data":[]}`.
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `ORDER_ID` (path, required, string) — Order ID
- `current_count` (query, optional, integer) — Number of messages already loaded. This is an offset count, not a cursor.
Returns:
- `200` Conversation messages, an empty data array when the valid order has no conversation, or a legacy authentication error returned with HTTP 200: `application/json` object{success*: boolean enum=[True], data*: array<OrderMessage>} | ErrorResponse
- `400` The current_count parameter is invalid: `application/json` ErrorResponse
- `403` The API key is invalid or disabled, or the authenticated user cannot access order management: `application/json` ErrorResponse
- `404` The shop or order does not exist, or the order is not visible to the authenticated API client: `application/json` ErrorResponse
- `429` The Open API request rate limit was reached: `application/json` ErrorResponse
- `502` The upstream conversation service returned an error: `application/json` ErrorResponse
- `504` The upstream conversation service timed out: `application/json` ErrorResponse

### `GET /shops/{SHOP_ID}/orders_returned` — List of return orders
Does: Get list of return orders
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `status` (query, optional, integer) — Order status
- `update_status` (query, optional, string enum=['inserted_at', 'updated_at', '0', '2', '1', '4']) — Filter orders by time
- `start_time` (query, optional, integer) — Start date (unix timestamp)
- `end_time` (query, optional, integer) — End date (unix timestamp)
Returns:
- `200` Success: `application/json` object{data?: array<ReturnOrder>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer}

### `POST /shops/{SHOP_ID}/orders_returned` — Create return order
Does: Create return order
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{discount_from_order_to_returned?: integer, order_additional*: object{bill_email?: string, bill_full_name?: string, bill_phone_number?: string, cash?: integer, discount?: integer, items*: array<object>, note?: string, note_print?: string, order_currency?: string, payment_from_customers_exchange_order?: integer, prepaid?: integer, received_at_shop?: boolean, shipping_address?: object, shipping_fee?: integer, shop_customer_id?: string, surcharge?: integer, warehouse_id*: string}, order_to_returned?: object{id?: string}, returned_items*: array<object>, shop_customer_id?: string, status*: integer, warehouse_id*: string}
Returns:
- `200` Success: `application/json` ReturnOrder

### `GET /shops/{SHOP_ID}/partners` — Partner list
Does: Get list of shipping partners
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `POST /shops/{SHOP_ID}/products/get_logistics_shipping_document` — Get link print label
Does: Get link to print shipping label and packing slips
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `document_type` (query, optional, string enum=['SL_PL', 'SHIPPING_LABEL', 'PICK_LIST']) — Document type
- body (required): `application/json` object{params*: array<object>}
Returns:
- `200` Success: `application/json` object{data?: array<string>, success?: boolean}

### `GET /shops/{SHOP_ID}/projects` — Project list
Does: Get list of projects
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` Project

## Product

### `GET /shops/{SHOP_ID}/brand` — Product brand list
Does: Get list of product brands
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `search` (query, optional, string) — Search by brand name or brand ID
Returns:
- `200` Success: `application/json` object{data?: array<Brand>}

### `GET /shops/{SHOP_ID}/categories` — Product categories
Does: Get list of product categories
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `POST /shops/{SHOP_ID}/categories` — Create product category
Does: Create product category
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{name*: string, parent_id?: string}
Returns:
- `200` Success: `application/json` Category

### `GET /shops/{SHOP_ID}/materials_products` — Product material
Does: Get list of product materials
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/product_measurements/get_measure` — List of measure groups
Does: Get list of measure groups
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `POST /shops/{SHOP_ID}/products` — Create product
Does: Create product
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{product*: Product}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `PUT /shops/{SHOP_ID}/products/update_hide` — Hide product
Does: Hide product
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{is_hide*: boolean, product_ids*: array<string>}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `GET /shops/{SHOP_ID}/products/variations` — Product list
Does: Get list of products and variations, including per-warehouse stock, selling speed (for low-stock detection), and suppliers.
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page_size` (query, optional, integer) — Page size
- `page_number` (query, optional, integer) — Page number
- `search` (query, optional, string) — Search keyword
- `selling_status` (query, optional, string enum=['none', 'bad', 'normal', 'star']) — Selling speed
- `product_status` (query, optional, string enum=['locked', 'not_locked']) — Product status
- `category_id[]` (query, optional, array<integer>) — Category IDs
- `is_filter_categories_by_or` (query, optional, boolean) — Filter category by "or" condition
- `filter_exclude_categories` (query, optional, boolean) — Filter exclude category
- `warehouse_until` (query, optional, string) — Get inventory information at time
- `promotion_advance[]` (query, optional, array<string>) — Promotion advance ID
- `manipulationWarehouse[]` (query, optional, array<string>) — Manipulation warehouse ID
- `startDate` (query, optional, integer) — Product creation start time
- `endDate` (query, optional, integer) — Product creation end time
- `start_time_update` (query, optional, integer) — Product update start time
- `end_time_update` (query, optional, integer) — Product update end time
- `included_composite` (query, optional, string enum=['parent', 'children', False]) — Filter composite products
- `variation_ids[]` (query, optional, array<string>) — Filter by variation ID
- `product_attributes[]` (query, optional, array<string>) — Filter by product attribute
- `remainQuantity` (query, optional, string) — Filter variations by **remaining (sellable) quantity** (`remain_quantity`). JSON-encoded object: - `type`: `"greaterOrEqual"` \| `"smallerOrEqual"` \| `"between"` - `value`: threshold for `greaterOrEqual` / `smallerOrEqual` - `minValue`, `maxValue`: range for `between` - `warehouseId`: `"all"` \| a warehouse UUID \| array of UUIDs — restricts which warehouses participate - `isFilterTotal`: `false` (default) compares per-warehouse; `true` compares SUM across the selected warehouses When any quantity filter (`remainQuantity` / `actualQuantity` / `waittingQuantity` / `returningQuantity` / `pendingQuantity` / `totalQuantity`) is set, response variations include a `warehouse_ids` array listing the warehouses that matched.
- `actualQuantity` (query, optional, string) — Filter variations by **actual on-hand quantity** (`actual_remain_quantity`). Same JSON shape as `remainQuantity`.
- `waittingQuantity` (query, optional, string) — Filter variations by **waiting/pending-to-ship quantity** (`waitting_quantity`). Same JSON shape as `remainQuantity`. (Note: param name keeps the `waitt-` spelling for backward compatibility with existing clients.)
- `returningQuantity` (query, optional, string) — Filter variations by **quantity in return process** (`returning_quantity`). Same JSON shape as `remainQuantity`.
- `pendingQuantity` (query, optional, string) — Filter variations by **reserved/pending quantity** (`pending_quantity`). Same JSON shape as `remainQuantity`.
- `totalQuantity` (query, optional, string) — Filter variations by **total quantity** (`total_quantity`). Same JSON shape as `remainQuantity`.
- `limit_quantity_to_warn` (query, optional, boolean) — When `true`, return only products whose remaining stock has reached the per-product warning threshold — i.e. **"running out of stock"**. The threshold is configured per-product (`limit_quantity_to_warn` on Product or Variation, depending on the product's `warning_by_variation` setting).
- `defectQuantity` (query, optional, boolean) — When `true`, return only variations that have **damaged/defective stock** (`defect_quantity > 0` in at least one warehouse).
- `nearly_out` (query, optional, boolean) — When `true`, return only variations flagged as **nearly out of stock** in at least one warehouse (the precomputed `nearly_out` flag on the warehouse row). Similar to `limit_quantity_to_warn` but reads the stored per-warehouse flag instead of recomputing the threshold at query time.
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `PUT /shops/{SHOP_ID}/products/{PRODUCT_ID}` — Update product information
Does: Update product information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `PRODUCT_ID` (path, required, string) — Product ID
- body (required): `application/json` object{product*: Product}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `GET /shops/{SHOP_ID}/products/{PRODUCT_SKU}` — Get product information
Does: Get product information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `PRODUCT_SKU` (path, required, string) — Product SKU or ID
Returns:
- `200` Success: `application/json` Product

### `POST /shops/{SHOP_ID}/tags_products` — Create product tag
Does: Create product tag
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{name*: string}
Returns:
- `200` Success: `application/json` object{data?: object{id?: integer, name?: string, note?: string, shop_id?: integer, inserted_at?: string, updated_at?: string}, success?: boolean}

### `POST /shops/{SHOP_ID}/variations/update_composite_product` — Update composite product
Does: Update composite product information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{variation_id*: string, composite_products*: array<object>}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `POST /shops/{SHOP_ID}/variations/update_quantity` — Updated inventory of many variations
Does: Update inventory quantity for multiple variations
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{is_actual_remain_quantity?: boolean, variations_warehouses*: array<object>}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `POST /shops/{SHOP_ID}/variations/{VARIATION_ID}/update_quantity` — Update inventory
Does: Update inventory quantity for a variation
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `VARIATION_ID` (path, required, string) — Variation ID
- body (required): `application/json` object{variations_warehouses*: array<object>}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Promotion

### `GET /shops/{SHOP_ID}/promotion_advance` — Get promotion product list
Does: Get list of promotions
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `textSearch` (query, optional, string) — Text search
Returns:
- `200` Success: `application/json` object{data?: array<Promotion>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/promotion_advance` — Create promotion product
Does: Create promotion
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{promotion_advance*: object{name*: string, start_time?: integer, end_time?: integer, warehouse_ids?: array<string>, customer_tags?: array<string>, order_sources?: array<object>, type*: string enum=['discount_by_product', 'discount_by_order_price', 'fixed_prices', 'coupon', 'double_reward_point', 'discount_by_coupon_id', 'discount_by_attachment_products'], group_name?: string, is_activated?: boolean, is_variation?: boolean, coupon_info?: object, promo_code_info?: object, items?: array<object>, is_free_shipping?: boolean, discount_by_quantity?: integer, bonus_items?: array<object>, is_discount_in_birthday_customer?: boolean, arr_level_promotion?: array<object>, total_quantity_bonus?: integer, priority_level?: integer, type_employee?: string, free_products?: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `POST /shops/{SHOP_ID}/promotion_advance/delete_multi` — Activate/Deactivate/Delete promotions
Does: Activate, deactivate or delete multiple promotions
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{ids*: array<string>, type_action*: string enum=['DEACTIVE_PROMOTIONS', 'ACTIVE_PROMOTIONS', 'DELETE_PROMOTIONS']}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `PUT /shops/{SHOP_ID}/promotion_advance/{PROMOTION_ID}` — Update promotion product
Does: Update promotion
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `PROMOTION_ID` (path, required, string) — Promotion ID
- body (required): `application/json` object{promotion_advance*: Promotion}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Purchase

### `GET /shops/{SHOP_ID}/purchases` — List of purchases
Does: Get list of purchases
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `status` (query, optional, integer enum=[-2, -1, 0, 1, 2]) — Status
- `type` (query, optional, string) — Type
- `get_time_import` (query, optional, boolean) — Get time import
Returns:
- `200` Success: `application/json` object{data?: array<Purchase>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/purchases` — Create purchase
Does: Create purchase
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{purchase*: object{note?: string, status*: integer, not_create_transaction?: boolean, auto_create_debts?: boolean, supplier_products_id?: integer, shop_id?: integer, warehouse_id*: string, change_received_at?: boolean, received_at?: integer, images?: array<string>, items*: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `POST /shops/{SHOP_ID}/purchases/separate` — Separate purchase
Does: Separate a purchase into multiple purchases
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{newPurchase*: object{auto_create_debts?: boolean, discount?: integer, images?: array<string>, items?: array<object>, not_create_transaction?: boolean, note?: string, prepaid_debt?: integer, received_at?: integer, status?: integer, supplier_products_id?: integer, tags?: array<integer>, transport_fee?: integer, warehouse_id?: string}, oldPurchase*: object{id*: string, auto_create_debts?: boolean, discount?: integer, images?: array<string>, items?: array<object>, not_create_transaction?: boolean, note?: string, prepaid_debt?: integer, received_at?: integer, status?: integer, supplier_products_id?: integer, tags?: array<integer>, transport_fee?: integer, warehouse_id?: string}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `PUT /shops/{SHOP_ID}/purchases/{PURCHASE_ID}` — Update purchase
Does: Update purchase
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `PURCHASE_ID` (path, required, string) — Purchase ID
- body (required): `application/json` object{purchase*: object{note?: string, status?: integer enum=[-1, 0, 1, 2], not_create_transaction?: boolean, auto_create_debts?: boolean, supplier_products_id?: integer, warehouse_id*: string, change_received_at?: boolean, received_at?: integer, images?: array<string>, items?: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Shop

### `GET /shops` — Shop information
Does: Get shop information
Expects:
- no documented inputs beyond authentication
Returns:
- `200` Success: `application/json` object{shops?: array<object>, success?: boolean}

## Statistics

### `GET /shops/{SHOP_ID}/analytics/get_analytic_fields` — List of analytic fields
Does: Get list of analytic fields
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/analytics/get_list_formula` — List of customized formulas
Does: Get list of customized formulas
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/analytics/sale` — Order statistics
Does: Get order statistics
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `since` (query, optional, string) — Start date
- `until` (query, optional, string) — End date
- `split_by[]` (query, optional, array<string enum=['Time.hour', 'Time.day', 'Time.month', 'Time.year', 'Order.source', 'Order.order_sources', 'Order.status', 'Order.warehouse_id', 'Order.post_id', 'Order.partner_id', 'Order.marketplace_id', 'Order.country_code', 'Order.province_id', 'Order.district_id', 'Order.commune_id', 'Order.region_filter', 'Order.tag', 'Order.is_wholesale', 'Order.is_livestream', 'Order.livestream_manager_ids', 'Order.total_price', 'Order.ads_or_normal', 'Order.ad_account_id', 'Order.ad_id', 'User.id', 'User.sale_group', 'User.department_id', 'Customer.id', 'Customer.level_id', 'Customer.new', 'Variation.id', 'Variation.product_id', 'Variation.category', 'Variation.supplier', 'Variation.brand_id', 'Variation.tag', 'Variation.price_range', 'Variation.quantity_range', 'Variation.upsale', 'Variation.quantity', 'UTM.p_utm_source', 'UTM.p_utm_campaign', 'UTM.p_utm_medium', 'UTM.p_utm_term', 'UTM.p_utm_content', 'Promotion.default', 'Promotion.advance', 'Promotion.combo', 'Ads.ad_id', 'Ads.ad_set_id', 'Ads.ad_campaign_id']>) — Group statistics by one or more dimensions. Each value is a `<Table>.<field>` key. - `Time.hour` / `Time.day` / `Time.month` / `Time.year` — by date bucket - `Order.source` / `Order.order_sources` — by order source / account - `Order.status` — by order status code - `Order.warehouse_id` — by warehouse - `Order.post_id` — by Facebook post - `Order.partner_id` — by shipping carrier - `Order.marketplace_id` — by e-commerce marketplace - `Order.country_code` / `Order.province_id` / `Order.district_id` / `Order.commune_id` / `Order.region_filter` — by shipping geography - `Order.tag` — by order tag - `Order.is_wholesale` / `Order.is_livestream` — wholesale / livestream flag - `Order.livestream_manager_ids` — by livestream manager - `Order.total_price` — by order total price bucket - `Order.ads_or_normal` / `Order.ad_account_id` / `Order.ad_id` — ad partitioning - `User.id` / `User.sale_group` / `User.department_id` — by staff / sale group / department - `Customer.id` / `Customer.level_id` / `Customer.new` — by customer / level / new vs. old - `Variation.id` / `Variation.product_id` — by variation / product - `Variation.category` / `Variation.supplier` / `Variation.brand_id` / `Variation.tag` — by product taxonomy - `Variation.price_range` / `Variation.quantity_range` — by product price/quantity bucket - `Variation.upsale` / `Variation.quantity` — upsell flag / sold quantity - `UTM.p_utm_source` / `UTM.p_utm_campaign` / `UTM.p_utm_medium` / `UTM.p_utm_term` / `UTM.p_utm_content` — by UTM tag - `Promotion.default` / `Promotion.advance` / `Promotion.combo` — by promotion / combo - `Ads.ad_id` / `Ads.ad_set_id` / `Ads.ad_campaign_id` — by ad / ad set / campaign
- `filter` (query, optional, object{[key]: array<string>}) — Filter applied to the order set. Object keyed by `<Table>.<field>`; each value is an array of strings. Append `_exclude` to a key to negate it (e.g. `Order.status_exclude`, `Variation.category_exclude`). Append `_and` to AND-combine multi-valued list filters (e.g. `Variation.tags_and`). Common keys: - `Variation.id` / `Variation.product_id` — by variation / product - `Variation.category` / `Variation.supplier` / `Variation.brand_id` / `Variation.brand` — by product taxonomy - `Variation.tag` / `Variation.tags` / `Variation.attribute` — by product tag / attribute - `Variation.price_range` / `Variation.quantity_range` / `Variation.quantity` — by product price/quantity - `Variation.upsale` / `Variation.one_time_product` / `Variation.is_bonus_product` / `Variation.product_price_of_zero` / `Variation.unlink_ecommerce` — flag filters - `Order.source` / `Order.source_exclude` / `Order.order_sources` — order source - `Order.status` — order status code - `Order.warehouse_id` / `Order.post_id` / `Order.partner_id` / `Order.shop_partner_id` / `Order.marketplace_id` — operational filters - `Order.country_code` / `Order.province_id` / `Order.district_id` / `Order.commune_id` / `Order.region_filter` / `Order.region_filter_phil` — shipping geography - `Order.tag` / `Order.is_wholesale` / `Order.is_livestream` / `Order.received_at_shop` / `Order.is_upsale_order` — order flags - `Order.total_price` / `Order.revenue` — by total/revenue bucket - `Order.ad_id` / `Order.ads_source` / `Order.ad_account_id` / `Order.ads_or_normal` — ads filters - `Order.order_currency` — order currency - `Order.id` / `Order.project` — by order id / project - `Order.p_utm_source` / `Order.p_utm_campaign` / `Order.p_utm_medium` / `Order.p_utm_term` / `Order.p_utm_content` / `Order.utm_affiliate` / `Order.link` — UTM filters - `Order.instant` / `Order.N24H` / `Order.GSGN` — service partner filters - `Order.livestream_manager_id` / `Order.livestream_manager_ids` — livestream manager - `User.id` / `User.sale_group` / `User.department_id` / `User.pke_mkter` / `User.assigning_seller_id` / `User.assigning_care_id` / `User.item_assign_seller_id` — staff filters - `Customer.id` / `Customer.level_id` / `Customer.gender` / `Customer.tag` / `Customer.conversation_tags` / `Customer.new` / `Customer.referral_code` — customer filters - `Promotion.default` / `Promotion.advance` / `Promotion.id` / `Promotion.combo` — promotion filters
- `success_status` (query, optional, string) — Success status
- `success_record` (query, optional, string) — Success record
- `user_type` (query, optional, string) — User type
- `returned_record` (query, optional, string) — Returned record
- `select_fields[]` (query, optional, array<string>) — Select fields
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/statistic_custom/folders` — List of custom statistic folders
Does: Get list of custom statistic folders and their report items (folder_items). Each folder groups related custom reports configured for the shop (e.g. revenue, orders, products, finance, debts).
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{success?: boolean, folders?: array<object>}

## Statistics inventory analytics

### `GET /shops/{SHOP_ID}/inventory_analytics/inventory` — Statistics by variant
Does: Get inventory statistics grouped by product variant
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `start_date` (query, required, integer) — Start date (unix timestamp)
- `end_date` (query, required, integer) — End date (unix timestamp)
- `type` (query, required, string enum=['actual', 'remain']) — Statistics by
- `warehouse_ids[]` (query, optional, array<string>) — Filter histories by warehouse ID(s). Restricts the inventory movements considered to the listed warehouses.
- `variation_ids[]` (query, optional, array<string>) — Filter by variation IDs. When `is_exclude_variation=true`, this list becomes an exclusion list.
- `is_exclude_variation` (query, optional, boolean) — When true, treat `variation_ids[]` as an exclusion list instead of an inclusion list.
- `product_ids[]` (query, optional, array<string>) — Filter by product IDs. When `is_exclude_product=true`, this list becomes an exclusion list.
- `is_exclude_product` (query, optional, boolean) — When true, treat `product_ids[]` as an exclusion list instead of an inclusion list.
- `category_ids[]` (query, optional, array<integer>) — Filter by category IDs. A single integer value is also accepted (`category_ids=567`).
- `brand_ids[]` (query, optional, array<string>) — Filter by brand IDs (UUID). Special value `no_value` matches products without a brand.
- `product_tags[]` (query, optional, array<string>) — Filter by product tag IDs (integers serialized as strings). Special value `no_value` matches products without any tag. Combine with `filter_exclude_tag=true` to negate the filter.
- `filter_exclude_tag` (query, optional, boolean) — When true, treat `product_tags[]` as an exclusion list. Products with any of the listed tags are excluded.
- `supplier_product_ids[]` (query, optional, array<string>) — Filter by supplier IDs (integers serialized as strings). Special value `no_value` matches products without a supplier. By default the product must contain ALL listed supplier IDs; set `is_filter_supplier_by_or=true` to match ANY.
- `is_filter_supplier_by_or` (query, optional, boolean) — When true, OR-combine the `supplier_product_ids[]` filter (match any) instead of AND (match all).
- `manipulation_warehouse_ids[]` (query, optional, array<string>) — Filter by manipulation warehouses configured on the product. By default the product must contain ALL listed warehouses; set `is_filter_manipulation_warehouse_by_or=true` to match ANY. Products without any manipulation warehouse are always included.
- `is_filter_manipulation_warehouse_by_or` (query, optional, boolean) — When true, OR-combine the `manipulation_warehouse_ids[]` filter (match any) instead of AND (match all).
- `data_sort` (query, optional, string) — JSON-encoded sort spec `{"sort_by": <field>, "asc_desc": "asc"\|"desc"}`. Supported `sort_by` values: `product_id`, `product_name`, `variation`, `purchase_import`, `purchase_export`, `return_import`, `transfer_import`, `transfer_export`, `sell_export`, `stocktaking_import`, `stocktaking_export`, `other_import`, `other_export`, `total_import_value`, `total_export_value`, `early_actual`, `late_actual`, `early_actual_value`, `late_actual_value`.
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, total_entries?: integer, total_pages?: integer, success?: boolean}

### `GET /shops/{SHOP_ID}/inventory_analytics/inventory_by_product` — Statistics by product
Does: Get inventory statistics grouped by product
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `start_date` (query, required, integer) — Start date (unix timestamp)
- `end_date` (query, required, integer) — End date (unix timestamp)
- `type` (query, required, string enum=['actual', 'remain']) — Statistics by
- `warehouse_ids[]` (query, optional, array<string>) — Filter histories by warehouse ID(s). Restricts the inventory movements considered to the listed warehouses.
- `variation_ids[]` (query, optional, array<string>) — Filter by variation IDs. When `is_exclude_variation=true`, this list becomes an exclusion list.
- `is_exclude_variation` (query, optional, boolean) — When true, treat `variation_ids[]` as an exclusion list instead of an inclusion list.
- `product_ids[]` (query, optional, array<string>) — Filter by product IDs. When `is_exclude_product=true`, this list becomes an exclusion list.
- `is_exclude_product` (query, optional, boolean) — When true, treat `product_ids[]` as an exclusion list instead of an inclusion list.
- `category_ids[]` (query, optional, array<integer>) — Filter by category IDs. A single integer value is also accepted (`category_ids=567`).
- `brand_ids[]` (query, optional, array<string>) — Filter by brand IDs (UUID). Special value `no_value` matches products without a brand.
- `product_tags[]` (query, optional, array<string>) — Filter by product tag IDs (integers serialized as strings). Special value `no_value` matches products without any tag. Combine with `filter_exclude_tag=true` to negate the filter.
- `filter_exclude_tag` (query, optional, boolean) — When true, treat `product_tags[]` as an exclusion list. Products with any of the listed tags are excluded.
- `supplier_product_ids[]` (query, optional, array<string>) — Filter by supplier IDs (integers serialized as strings). Special value `no_value` matches products without a supplier. By default the product must contain ALL listed supplier IDs; set `is_filter_supplier_by_or=true` to match ANY.
- `is_filter_supplier_by_or` (query, optional, boolean) — When true, OR-combine the `supplier_product_ids[]` filter (match any) instead of AND (match all).
- `manipulation_warehouse_ids[]` (query, optional, array<string>) — Filter by manipulation warehouses configured on the product. By default the product must contain ALL listed warehouses; set `is_filter_manipulation_warehouse_by_or=true` to match ANY. Products without any manipulation warehouse are always included.
- `is_filter_manipulation_warehouse_by_or` (query, optional, boolean) — When true, OR-combine the `manipulation_warehouse_ids[]` filter (match any) instead of AND (match all).
- `data_sort` (query, optional, string) — JSON-encoded sort spec `{"sort_by": <field>, "asc_desc": "asc"\|"desc"}`. Supported `sort_by` values: `product_id`, `product_name`, `variation`, `purchase_import`, `purchase_export`, `return_import`, `transfer_import`, `transfer_export`, `sell_export`, `stocktaking_import`, `stocktaking_export`, `other_import`, `other_export`, `total_import_value`, `total_export_value`, `early_actual`, `late_actual`, `early_actual_value`, `late_actual_value`.
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, total_entries?: integer, total_pages?: integer, success?: boolean}

## Stocktaking

### `GET /shops/{SHOP_ID}/stocktakings` — Stocktaking list
Does: Get list of stocktakings
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `status` (query, optional, integer enum=[-2, -1, 0, 1, 2]) — Status
Returns:
- `200` Success: `application/json` object{data?: array<Stocktaking>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/stocktakings` — Create stocktaking
Does: Create stocktaking
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{stocktaking*: object{warehouse_id*: string, items*: array<object>, note?: string, status*: integer, inserted_at?: string, stocktaking_at?: string, stocktaking_by?: string, stocktaking_by_value?: array<string>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `GET /shops/{SHOP_ID}/stocktakings/{STOCKTAKING_ID}` — Get stocktaking information
Does: Get stocktaking information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `STOCKTAKING_ID` (path, required, string) — Stocktaking ID
Returns:
- `200` Success: `application/json` object{data?: Stocktaking, success?: boolean}

### `PUT /shops/{SHOP_ID}/stocktakings/{STOCKTAKING_ID}` — Update stocktaking
Does: Update stocktaking
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `STOCKTAKING_ID` (path, required, string) — Stocktaking ID
- body (required): `application/json` object{stocktaking*: object{items?: array<object>, note?: string, status?: integer, stocktaking_at?: string, stocktaking_by?: string, stocktaking_by_value?: array<string>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Supplier

### `GET /shops/{SHOP_ID}/supplier` — Supplier list
Does: Get list of suppliers
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, success?: boolean, total_debt?: integer, total_entries?: integer, total_pages?: integer}

## Transaction

### `POST /shops/{SHOP_ID}/adv_costs` — Create advertising cost
Does: Create advertising cost
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{params*: object{cost_date*: string, transaction*: object, items*: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `GET /shops/{SHOP_ID}/payment_accounts/get_payment_histories` — Transaction history
Does: Get payment transaction history
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/transactions` — List of transaction
Does: Get list of transactions
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `status` (query, optional, integer enum=[-1, 0, 1, 2, 3]) — Status
- `startDateTime` (query, optional, integer) — Start time
- `endDateTime` (query, optional, integer) — End time
Returns:
- `200` Success: `application/json` object{data?: array<Transaction>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `POST /shops/{SHOP_ID}/transactions` — Create transaction
Does: Create transaction
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{transaction*: object{name*: string, note?: string, amount?: integer, is_locked?: boolean, tag_ids?: array<string>, payments?: array<string enum=['cash', 'transfer_money', 'charged_by_card', 'charged_by_momo', 'charged_by_vnpay', 'charged_by_kredivo', 'charged_by_fundiin', 'charged_by_qrpay']>, supplier_products_id?: integer, is_accounting?: boolean, time_incurred?: string, payment_debts_to_suppliers?: boolean, images?: array<string>, orderId?: string}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Voucher

### `GET /shops/{SHOP_ID}/vouchers` — List of voucher
Does: Get list of vouchers
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<Voucher>, success?: boolean}

### `POST /shops/{SHOP_ID}/vouchers` — Create voucher
Does: Create voucher
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{name*: string, promo_code_info*: object{discount*: integer, is_percent*: boolean, max_discount_by_percent?: integer}, is_free_shipping?: boolean, is_activated?: boolean, customer_tags?: array<string>, start_time*: string, end_time*: string}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `POST /shops/{SHOP_ID}/vouchers/create_multi` — Create multi voucher
Does: Create multiple vouchers
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{create_multi_voucher*: integer, promo_code_info*: object{discount*: integer, is_percent*: boolean, max_discount_by_percent?: integer}, is_free_shipping?: boolean, is_activated?: boolean, customer_tags?: array<string>, start_time*: string, end_time*: string}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `GET /shops/{SHOP_ID}/vouchers/{VOUCHER_ID}` — Get voucher info
Does: Get voucher information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `VOUCHER_ID` (path, required, string) — Voucher ID
Returns:
- `200` Success: `application/json` object{data?: Voucher, success?: boolean}

## Warehouse

### `GET /shops/{SHOP_ID}/inventory_histories` — Inventory histories
Does: Get inventory history
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, required, integer) — Page number
- `page_size` (query, required, integer) — Page size
- `warehouse_id` (query, optional, string) — Warehouse ID
- `variation_ids[]` (query, optional, array<string>) — Variation IDs
- `startDate` (query, optional, integer) — Start date (unix timestamp)
- `endDate` (query, optional, integer) — End date (unix timestamp)
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `GET /shops/{SHOP_ID}/warehouses` — Warehouse list
Does: Get list of warehouses
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
Returns:
- `200` Success: `application/json` object{data?: array<Warehouse>}

### `POST /shops/{SHOP_ID}/warehouses` — Create warehouse
Does: Create warehouses
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{name*: string, address?: string, phone_number?: string, province_id?: string, district_id?: string, commune_id?: string, country_code?: string, shelf_config*: object{col?: string}, batch_config?: object{col?: string, line?: string, row?: string}, custom_shelf_config?: object{custom_config?: object}, custom_batch_config?: object{custom_config?: object}, hide_config_batch_shelf?: boolean}
Returns:
- `200` Success: `application/json` Warehouse

### `PUT /shops/{SHOP_ID}/warehouses/{WAREHOUSE_ID}` — Update warehouse
Does: Update warehouse
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `WAREHOUSE_ID` (path, required, string) — Warehouse ID
- body (required): `application/json` object{name*: string, address?: string, phone_number?: string, province_id?: string, district_id?: string, commune_id?: string, country_code?: string, shelf_config*: object{col?: string}, batch_config?: object{col?: string, line?: string, row?: string}, custom_shelf_config?: object{custom_config?: object}, custom_batch_config?: object{custom_config?: object}, hide_config_batch_shelf?: boolean}
Returns:
- `200` Success: `application/json` Warehouse

## Warehouse Transfer

### `GET /shops/{SHOP_ID}/transfers` — List of warehouse transfers
Does: Get list of warehouse transfers
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `status` (query, optional, integer enum=[0, 1, 2]) — Status
- `startDate` (query, optional, integer) — Start date
- `endDate` (query, optional, integer) — End date
Returns:
- `200` Success: `application/json` object{data?: array<WarehouseTransfer>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `GET /shops/{SHOP_ID}/transfers/get_status_history/{TRANSFER_ID}` — History of warehouse transfer status updates
Does: Get history of warehouse transfer status updates
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `TRANSFER_ID` (path, required, string) — Transfer ID
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `POST /shops/{SHOP_ID}/transfers/multi` — Create warehouse transfer
Does: Create warehouse transfer
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{transfer*: object{from_warehouse_id*: string, to_warehouse_ids*: array<string>, shipping_fee?: integer, note?: string, images?: array<string>, inserted_at?: string, items*: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

### `PUT /shops/{SHOP_ID}/transfers/{TRANSFER_ID}` — Update warehouse transfer
Does: Update warehouse transfer
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `TRANSFER_ID` (path, required, string) — Transfer ID
- body (required): `application/json` object{transfer*: object{status*: integer enum=[0, 1, 2], from_warehouse_id*: string, shipping_fee?: integer, note?: string, images?: array<string>, inserted_at?: string, change_inserted_at?: boolean, items?: array<object>}}
Returns:
- `200` Success: `application/json` object{success?: boolean}

## Webhook

### `PUT /shops/{SHOP_ID}` — Webhook configuration
Does: Configure webhook settings. Go to **Setting -> Advance -> Third-party connection -> Webhook/API** to configure: - Webhook URL (Required) - Email error message - Request Headers - Webhook types: `orders`, `customers`, `products`, `variations_warehouses`, or CRM table names ## Webhook Response Types When webhook is enabled, the system sends POST requests to the configured URL. Response schema: - **`orders`**: See [WebhookOrderResponse](#model/WebhookOrderResponse) schema - **`customers`**: See [WebhookCustomerResponse](#model/WebhookCustomerResponse) schema - **`products`**: See [WebhookProductResponse](#model/WebhookProductResponse) schema - **`variations_warehouses`**: See [WebhookInventoryResponse](#model/WebhookInventoryResponse) schema - **CRM table names**: See [WebhookCRMResponse](#model/WebhookCRMResponse) schema
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- body (required): `application/json` object{shop*: object{webhook_enable?: boolean, webhook_url?: string, webhook_email?: string, webhook_types?: array<string>, webhook_partner?: string, webhook_headers?: object}}
Returns:
- `200` Success: `application/json` object{shop?: object{webhook_enable?: boolean, webhook_url?: string, webhook_email?: string, webhook_types?: array<string>, webhook_partner?: string, webhook_headers?: object, additionalProperties?: string}, success?: boolean}

## eCommerce

### `GET /shops/{SHOP_ID}/marketplace/get_account_info` — eCommerce Platform Account
Does: Get eCommerce platform account information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `account_id` (query, optional, string) — Account ID
- `marketplace_id` (query, optional, string) — Marketplace ID
- `name` (query, optional, string) — Account name
Returns:
- `200` Success: `application/json` object{data?: array<object>, success?: boolean}

### `GET /shops/{SHOP_ID}/marketplace/products` — eCommerce Platform Products
Does: Get eCommerce platform products information
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
Returns:
- `200` Success: `application/json` eCommerceProduct

### `GET /shops/{SHOP_ID}/marketplace/reverse_order` — List of reverse orders
Does: Get list of reverse orders on eCommerce platform
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `type_of_filter_time` (query, optional, string enum=['inserted_at', 'updated_at']) — Filter reverse orders by time
- `time[]` (query, optional, array<integer>) — Filter time interval
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}

### `GET /shops/{SHOP_ID}/shopee/evaluate` — Evaluation list
Does: Get list of evaluations on eCommerce platform
Expects:
- `SHOP_ID` (path, required, integer) — Shop ID
- `page` (query, optional, integer) — Page number
- `page_size` (query, optional, integer) — Page size
- `field_time` (query, optional, string enum=['evaluation_time', 'last_evaluation_time']) — Filter evaluations by time
- `evaluation_time[]` (query, optional, array<integer>) — Filter time interval
Returns:
- `200` Success: `application/json` object{data?: array<object>, page_number?: integer, page_size?: integer, success?: boolean, total_entries?: integer, total_pages?: integer}
