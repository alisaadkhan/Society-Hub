--
-- PostgreSQL database dump
--

\restrict os7UYqVtHy2IfMk5JTYgrhQo2zHHOHas8b5zKCPoL3DeYlYQfS8jy0zhouyEeLQ

-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.9

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'SQL_ASCII';
SET standard_conforming_strings = off;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET escape_string_warning = off;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.app_role AS ENUM (
    'SUPER_ADMIN',
    'PRESIDENT',
    'VP',
    'SECRETARY',
    'ACCOUNTANT',
    'EVENT_MANAGER',
    'MEDIA_HEAD',
    'MEMBER',
    'INTERN'
);


--
-- Name: budget_comment_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.budget_comment_type AS ENUM (
    'SUGGESTION',
    'REPLY'
);


--
-- Name: budget_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.budget_status AS ENUM (
    'DRAFT',
    'EXECUTIVE_REVIEW',
    'PENDING_ADMIN',
    'APPROVED',
    'REJECTED'
);


--
-- Name: content_post_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.content_post_status AS ENUM (
    'DRAFT',
    'SCHEDULED',
    'PUBLISHING',
    'PUBLISHED',
    'FAILED',
    'CANCELLED'
);


--
-- Name: event_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.event_status AS ENUM (
    'DRAFT',
    'PROPOSED',
    'APPROVED',
    'COMPLETED',
    'CANCELLED'
);


--
-- Name: join_request_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.join_request_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED'
);


--
-- Name: publish_target; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.publish_target AS ENUM (
    'INSTAGRAM'
);


--
-- Name: rsvp_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.rsvp_status AS ENUM (
    'GOING',
    'WAITLIST',
    'CANCELLED'
);


--
-- Name: society_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.society_status AS ENUM (
    'PENDING_APPROVAL',
    'ACTIVE',
    'SUSPENDED'
);


--
-- Name: task_priority; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.task_priority AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH'
);


--
-- Name: task_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.task_status AS ENUM (
    'TODO',
    'IN_PROGRESS',
    'DONE'
);


--
-- Name: transaction_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.transaction_type AS ENUM (
    'DEBIT',
    'CREDIT'
);


--
-- Name: get_user_society(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_user_society(_user_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT society_id FROM public.profiles WHERE id = _user_id;
$$;


--
-- Name: guard_budget_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_budget_status() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.status IN ('APPROVED','REJECTED') AND OLD.status <> NEW.status THEN
    -- Only service_role (edge function) may set final approval
    IF current_setting('request.jwt.claims', true)::jsonb->>'role' <> 'service_role' THEN
      RAISE EXCEPTION 'Budget approval must go through approval workflow';
    END IF;
  END IF;
  RETURN NEW;
END $$;


--
-- Name: guard_event_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_event_status() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.status IN ('APPROVED','CANCELLED','REJECTED') AND OLD.status <> NEW.status THEN
    IF current_setting('request.jwt.claims', true)::jsonb->>'role' <> 'service_role' THEN
      RAISE EXCEPTION 'Event status changes must go through approval workflow';
    END IF;
  END IF;
  RETURN NEW;
END $$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'name', split_part(NEW.email,'@',1))
  )
  ON CONFLICT (id) DO NOTHING;

  -- Default role: MEMBER (will be elevated by admin/president as needed)
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'MEMBER')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;


--
-- Name: handle_rsvp_capacity(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_rsvp_capacity() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE cap INT; going_count INT;
BEGIN
  SELECT capacity INTO cap FROM public.events WHERE id = NEW.event_id;
  IF cap IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'GOING' THEN
    SELECT count(*) INTO going_count FROM public.event_rsvps
      WHERE event_id = NEW.event_id AND status = 'GOING' AND id <> NEW.id;
    IF going_count >= cap THEN NEW.status := 'WAITLIST'; END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;


--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;


--
-- Name: increment_attendance(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.increment_attendance(_event_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  UPDATE public.events SET attendance_count = attendance_count + 1, updated_at = now()
  WHERE id = _event_id;
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: api_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.api_keys (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    name text NOT NULL,
    key_prefix text NOT NULL,
    key_hash text NOT NULL,
    scopes text[] DEFAULT ARRAY['read:events'::text] NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone,
    last_used_at timestamp with time zone
);


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    user_email text,
    action text NOT NULL,
    ip_address text,
    location_city text,
    location_country text,
    metadata jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    latitude double precision,
    longitude double precision,
    category text
);


--
-- Name: attendance_geo; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.attendance_geo WITH (security_invoker='true') AS
 SELECT COALESCE(NULLIF(location_country, ''::text), 'Unknown'::text) AS country,
    (count(*))::integer AS hits,
    max(created_at) AS last_seen
   FROM public.audit_logs
  WHERE (action = ANY (ARRAY['LOGIN'::text, 'ATTENDANCE_SCAN'::text]))
  GROUP BY COALESCE(NULLIF(location_country, ''::text), 'Unknown'::text);


--
-- Name: attendance_geo_cities; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.attendance_geo_cities WITH (security_invoker='true') AS
 SELECT COALESCE(location_city, 'Unknown'::text) AS city,
    COALESCE(location_country, 'Unknown'::text) AS country,
    avg(latitude) AS lat,
    avg(longitude) AS lng,
    (count(*))::integer AS hits,
    max(created_at) AS last_seen
   FROM public.audit_logs
  WHERE ((latitude IS NOT NULL) AND (longitude IS NOT NULL))
  GROUP BY COALESCE(location_city, 'Unknown'::text), COALESCE(location_country, 'Unknown'::text);


--
-- Name: budget_comments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.budget_comments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    budget_id uuid NOT NULL,
    line_item_id uuid,
    user_id uuid NOT NULL,
    comment text NOT NULL,
    type public.budget_comment_type DEFAULT 'SUGGESTION'::public.budget_comment_type NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: budget_line_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.budget_line_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    budget_id uuid NOT NULL,
    description text NOT NULL,
    category text,
    amount numeric(14,2) DEFAULT 0 NOT NULL,
    resolved boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: budgets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.budgets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    name text NOT NULL,
    total_amount numeric(14,2) DEFAULT 0 NOT NULL,
    status public.budget_status DEFAULT 'DRAFT'::public.budget_status NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    admin_remarks text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.budgets REPLICA IDENTITY FULL;


--
-- Name: content_posts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.content_posts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    event_id uuid,
    title text NOT NULL,
    caption text DEFAULT ''::text NOT NULL,
    image_url text,
    target public.publish_target DEFAULT 'INSTAGRAM'::public.publish_target NOT NULL,
    scheduled_for timestamp with time zone NOT NULL,
    status public.content_post_status DEFAULT 'DRAFT'::public.content_post_status NOT NULL,
    external_post_id text,
    last_error text,
    published_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.content_posts REPLICA IDENTITY FULL;


--
-- Name: event_attendance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_attendance (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    user_id uuid NOT NULL,
    scanned_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.event_attendance REPLICA IDENTITY FULL;


--
-- Name: event_feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_feedback (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    user_id uuid NOT NULL,
    rating integer NOT NULL,
    comment text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT event_feedback_rating_check CHECK (((rating >= 1) AND (rating <= 5)))
);


--
-- Name: event_rsvps; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_rsvps (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    user_id uuid NOT NULL,
    status public.rsvp_status DEFAULT 'GOING'::public.rsvp_status NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    name text NOT NULL,
    description text,
    event_date timestamp with time zone NOT NULL,
    location text,
    budget_allocated numeric DEFAULT 0 NOT NULL,
    attendance_count integer DEFAULT 0 NOT NULL,
    status public.event_status DEFAULT 'DRAFT'::public.event_status NOT NULL,
    qr_token uuid DEFAULT gen_random_uuid() NOT NULL,
    poster_url text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    capacity integer,
    allow_waitlist boolean DEFAULT true NOT NULL
);

ALTER TABLE ONLY public.events REPLICA IDENTITY FULL;


--
-- Name: join_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.join_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    society_id uuid NOT NULL,
    desired_role public.app_role DEFAULT 'MEMBER'::public.app_role NOT NULL,
    status public.join_request_status DEFAULT 'PENDING'::public.join_request_status NOT NULL,
    processed_by_id uuid,
    processed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: notification_preferences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_preferences (
    user_id uuid NOT NULL,
    budget_alerts boolean DEFAULT true NOT NULL,
    event_alerts boolean DEFAULT true NOT NULL,
    role_alerts boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    society_id uuid,
    title text NOT NULL,
    body text,
    category text DEFAULT 'INFO'::text NOT NULL,
    link text,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    deep_link_path text
);

ALTER TABLE ONLY public.notifications REPLICA IDENTITY FULL;


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    email text NOT NULL,
    name text,
    society_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    avatar_url text
);


--
-- Name: publish_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.publish_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    content_post_id uuid NOT NULL,
    society_id uuid NOT NULL,
    attempt_at timestamp with time zone DEFAULT now() NOT NULL,
    success boolean NOT NULL,
    http_status integer,
    response jsonb,
    error text
);


--
-- Name: rate_limits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rate_limits (
    id bigint NOT NULL,
    bucket_key text NOT NULL,
    window_started_at timestamp with time zone DEFAULT now() NOT NULL,
    count integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: rate_limits_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.rate_limits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: rate_limits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.rate_limits_id_seq OWNED BY public.rate_limits.id;


--
-- Name: tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    event_id uuid,
    title text NOT NULL,
    description text,
    assignee_id uuid,
    status public.task_status DEFAULT 'TODO'::public.task_status NOT NULL,
    priority public.task_priority DEFAULT 'MEDIUM'::public.task_priority NOT NULL,
    due_date timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.tasks REPLICA IDENTITY FULL;


--
-- Name: reputation_scores; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.reputation_scores WITH (security_invoker='true') AS
 SELECT p.id AS user_id,
    p.name,
    p.society_id,
    COALESCE(att.cnt, (0)::bigint) AS attendance_count,
    COALESCE(tk.cnt, (0)::bigint) AS tasks_done,
    COALESCE(ev.cnt, (0)::bigint) AS events_organized,
    COALESCE(bg.cnt, (0)::bigint) AS budgets_approved,
    ((((COALESCE(att.cnt, (0)::bigint) * 5) + (COALESCE(tk.cnt, (0)::bigint) * 10)) + (COALESCE(ev.cnt, (0)::bigint) * 25)) + (COALESCE(bg.cnt, (0)::bigint) * 15)) AS score
   FROM ((((public.profiles p
     LEFT JOIN ( SELECT event_attendance.user_id,
            count(*) AS cnt
           FROM public.event_attendance
          GROUP BY event_attendance.user_id) att ON ((att.user_id = p.id)))
     LEFT JOIN ( SELECT tasks.assignee_id AS user_id,
            count(*) AS cnt
           FROM public.tasks
          WHERE (tasks.status = 'DONE'::public.task_status)
          GROUP BY tasks.assignee_id) tk ON ((tk.user_id = p.id)))
     LEFT JOIN ( SELECT events.created_by AS user_id,
            count(*) AS cnt
           FROM public.events
          WHERE (events.status = 'APPROVED'::public.event_status)
          GROUP BY events.created_by) ev ON ((ev.user_id = p.id)))
     LEFT JOIN ( SELECT budgets.created_by AS user_id,
            count(*) AS cnt
           FROM public.budgets
          WHERE (budgets.status = 'APPROVED'::public.budget_status)
          GROUP BY budgets.created_by) bg ON ((bg.user_id = p.id)))
  WHERE ((p.society_id IS NOT NULL) AND ((p.society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: social_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.social_accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    platform public.publish_target DEFAULT 'INSTAGRAM'::public.publish_target NOT NULL,
    ig_business_account_id text,
    fb_page_id text,
    access_token text,
    token_expires_at timestamp with time zone,
    account_username text,
    connected_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: societies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.societies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    university_id uuid NOT NULL,
    name text NOT NULL,
    description text,
    status public.society_status DEFAULT 'PENDING_APPROVAL'::public.society_status NOT NULL,
    president_id uuid,
    vp_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: society_assets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.society_assets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    uploaded_by uuid,
    name text NOT NULL,
    storage_path text NOT NULL,
    mime_type text,
    size_bytes bigint,
    kind text DEFAULT 'OTHER'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: society_benchmarks; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.society_benchmarks WITH (security_invoker='true') AS
 SELECT id AS society_id,
    university_id,
        CASE
            WHEN ((id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) THEN name
            ELSE ('Society #'::text || substr(md5((id)::text), 1, 6))
        END AS display_name,
    (id = public.get_user_society(auth.uid())) AS is_self,
    COALESCE(( SELECT count(*) AS count
           FROM public.events e
          WHERE ((e.society_id = s.id) AND (e.status = 'APPROVED'::public.event_status))), (0)::bigint) AS events_approved,
    COALESCE(( SELECT count(*) AS count
           FROM (public.event_attendance ea
             JOIN public.events e ON ((e.id = ea.event_id)))
          WHERE (e.society_id = s.id)), (0)::bigint) AS total_attendance,
    COALESCE(( SELECT count(*) AS count
           FROM public.profiles p
          WHERE (p.society_id = s.id)), (0)::bigint) AS member_count,
    COALESCE(( SELECT sum(b.total_amount) AS sum
           FROM public.budgets b
          WHERE ((b.society_id = s.id) AND (b.status = 'APPROVED'::public.budget_status))), (0)::numeric) AS approved_budget
   FROM public.societies s;


--
-- Name: thread_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.thread_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    thread_id uuid NOT NULL,
    author_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: threads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.threads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    title text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    society_id uuid NOT NULL,
    amount numeric(14,2) NOT NULL,
    type public.transaction_type NOT NULL,
    description text NOT NULL,
    receipt_url text,
    fiscal_year text NOT NULL,
    created_by uuid,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: universities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.universities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    domain text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    society_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone
);


--
-- Name: rate_limits id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rate_limits ALTER COLUMN id SET DEFAULT nextval('public.rate_limits_id_seq'::regclass);


--
-- Name: api_keys api_keys_key_prefix_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_key_prefix_key UNIQUE (key_prefix);


--
-- Name: api_keys api_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: budget_comments budget_comments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budget_comments
    ADD CONSTRAINT budget_comments_pkey PRIMARY KEY (id);


--
-- Name: budget_line_items budget_line_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budget_line_items
    ADD CONSTRAINT budget_line_items_pkey PRIMARY KEY (id);


--
-- Name: budgets budgets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budgets
    ADD CONSTRAINT budgets_pkey PRIMARY KEY (id);


--
-- Name: content_posts content_posts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_posts
    ADD CONSTRAINT content_posts_pkey PRIMARY KEY (id);


--
-- Name: event_attendance event_attendance_event_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_attendance
    ADD CONSTRAINT event_attendance_event_id_user_id_key UNIQUE (event_id, user_id);


--
-- Name: event_attendance event_attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_attendance
    ADD CONSTRAINT event_attendance_pkey PRIMARY KEY (id);


--
-- Name: event_feedback event_feedback_event_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_feedback
    ADD CONSTRAINT event_feedback_event_id_user_id_key UNIQUE (event_id, user_id);


--
-- Name: event_feedback event_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_feedback
    ADD CONSTRAINT event_feedback_pkey PRIMARY KEY (id);


--
-- Name: event_rsvps event_rsvps_event_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_rsvps
    ADD CONSTRAINT event_rsvps_event_id_user_id_key UNIQUE (event_id, user_id);


--
-- Name: event_rsvps event_rsvps_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_rsvps
    ADD CONSTRAINT event_rsvps_pkey PRIMARY KEY (id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: events events_qr_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_qr_token_key UNIQUE (qr_token);


--
-- Name: join_requests join_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.join_requests
    ADD CONSTRAINT join_requests_pkey PRIMARY KEY (id);


--
-- Name: notification_preferences notification_preferences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_preferences
    ADD CONSTRAINT notification_preferences_pkey PRIMARY KEY (user_id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: publish_logs publish_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.publish_logs
    ADD CONSTRAINT publish_logs_pkey PRIMARY KEY (id);


--
-- Name: rate_limits rate_limits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rate_limits
    ADD CONSTRAINT rate_limits_pkey PRIMARY KEY (id);


--
-- Name: social_accounts social_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.social_accounts
    ADD CONSTRAINT social_accounts_pkey PRIMARY KEY (id);


--
-- Name: social_accounts social_accounts_society_id_platform_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.social_accounts
    ADD CONSTRAINT social_accounts_society_id_platform_key UNIQUE (society_id, platform);


--
-- Name: societies societies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.societies
    ADD CONSTRAINT societies_pkey PRIMARY KEY (id);


--
-- Name: society_assets society_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.society_assets
    ADD CONSTRAINT society_assets_pkey PRIMARY KEY (id);


--
-- Name: tasks tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);


--
-- Name: thread_messages thread_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.thread_messages
    ADD CONSTRAINT thread_messages_pkey PRIMARY KEY (id);


--
-- Name: threads threads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.threads
    ADD CONSTRAINT threads_pkey PRIMARY KEY (id);


--
-- Name: transactions transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_pkey PRIMARY KEY (id);


--
-- Name: universities universities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.universities
    ADD CONSTRAINT universities_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_user_id_role_society_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_society_id_key UNIQUE (user_id, role, society_id);


--
-- Name: idx_api_keys_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_api_keys_society ON public.api_keys USING btree (society_id);


--
-- Name: idx_attendance_event; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_event ON public.event_attendance USING btree (event_id);


--
-- Name: idx_audit_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_created ON public.audit_logs USING btree (created_at DESC);


--
-- Name: idx_audit_logs_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_category ON public.audit_logs USING btree (category);


--
-- Name: idx_audit_logs_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at DESC);


--
-- Name: idx_audit_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_user ON public.audit_logs USING btree (user_id);


--
-- Name: idx_budgets_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_budgets_society ON public.budgets USING btree (society_id);


--
-- Name: idx_comments_budget; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_comments_budget ON public.budget_comments USING btree (budget_id);


--
-- Name: idx_content_posts_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_posts_due ON public.content_posts USING btree (status, scheduled_for);


--
-- Name: idx_content_posts_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_posts_society ON public.content_posts USING btree (society_id);


--
-- Name: idx_event_rsvps_event; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_event_rsvps_event ON public.event_rsvps USING btree (event_id);


--
-- Name: idx_events_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_events_society ON public.events USING btree (society_id);


--
-- Name: idx_events_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_events_status ON public.events USING btree (status);


--
-- Name: idx_join_requests_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_join_requests_society ON public.join_requests USING btree (society_id);


--
-- Name: idx_join_requests_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_join_requests_user ON public.join_requests USING btree (user_id);


--
-- Name: idx_line_items_budget; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_line_items_budget ON public.budget_line_items USING btree (budget_id);


--
-- Name: idx_notifications_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id, created_at DESC);


--
-- Name: idx_profiles_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profiles_society ON public.profiles USING btree (society_id);


--
-- Name: idx_rate_limits_bucket_window; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rate_limits_bucket_window ON public.rate_limits USING btree (bucket_key, window_started_at DESC);


--
-- Name: idx_societies_university; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_societies_university ON public.societies USING btree (university_id);


--
-- Name: idx_society_assets_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_society_assets_society ON public.society_assets USING btree (society_id);


--
-- Name: idx_tasks_assignee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_assignee ON public.tasks USING btree (assignee_id);


--
-- Name: idx_tasks_event; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_event ON public.tasks USING btree (event_id);


--
-- Name: idx_tasks_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_society ON public.tasks USING btree (society_id);


--
-- Name: idx_thread_messages_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_thread_messages_thread ON public.thread_messages USING btree (thread_id, created_at);


--
-- Name: idx_transactions_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_transactions_society ON public.transactions USING btree (society_id);


--
-- Name: idx_user_roles_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_roles_user ON public.user_roles USING btree (user_id);


--
-- Name: budgets trg_budgets_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_budgets_updated BEFORE UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: content_posts trg_content_posts_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_content_posts_updated BEFORE UPDATE ON public.content_posts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: events trg_events_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_events_updated BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: budgets trg_guard_budget_status; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_guard_budget_status BEFORE UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.guard_budget_status();


--
-- Name: events trg_guard_event_status; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_guard_event_status BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.guard_event_status();


--
-- Name: join_requests trg_join_requests_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_join_requests_updated BEFORE UPDATE ON public.join_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: budget_line_items trg_line_items_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_line_items_updated BEFORE UPDATE ON public.budget_line_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: notification_preferences trg_notif_prefs_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_notif_prefs_updated BEFORE UPDATE ON public.notification_preferences FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: profiles trg_profiles_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: event_rsvps trg_rsvp_capacity; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_rsvp_capacity BEFORE INSERT OR UPDATE ON public.event_rsvps FOR EACH ROW EXECUTE FUNCTION public.handle_rsvp_capacity();


--
-- Name: social_accounts trg_social_accounts_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_social_accounts_updated BEFORE UPDATE ON public.social_accounts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: societies trg_societies_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_societies_updated BEFORE UPDATE ON public.societies FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: tasks trg_tasks_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_tasks_updated BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: transactions trg_transactions_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_transactions_updated BEFORE UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: universities trg_universities_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_universities_updated BEFORE UPDATE ON public.universities FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: audit_logs audit_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: budget_comments budget_comments_budget_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budget_comments
    ADD CONSTRAINT budget_comments_budget_id_fkey FOREIGN KEY (budget_id) REFERENCES public.budgets(id) ON DELETE CASCADE;


--
-- Name: budget_comments budget_comments_line_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budget_comments
    ADD CONSTRAINT budget_comments_line_item_id_fkey FOREIGN KEY (line_item_id) REFERENCES public.budget_line_items(id) ON DELETE CASCADE;


--
-- Name: budget_comments budget_comments_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budget_comments
    ADD CONSTRAINT budget_comments_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: budget_line_items budget_line_items_budget_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budget_line_items
    ADD CONSTRAINT budget_line_items_budget_id_fkey FOREIGN KEY (budget_id) REFERENCES public.budgets(id) ON DELETE CASCADE;


--
-- Name: budgets budgets_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budgets
    ADD CONSTRAINT budgets_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: budgets budgets_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.budgets
    ADD CONSTRAINT budgets_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: content_posts content_posts_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_posts
    ADD CONSTRAINT content_posts_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;


--
-- Name: content_posts content_posts_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_posts
    ADD CONSTRAINT content_posts_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: event_attendance event_attendance_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_attendance
    ADD CONSTRAINT event_attendance_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: events events_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: join_requests join_requests_processed_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.join_requests
    ADD CONSTRAINT join_requests_processed_by_id_fkey FOREIGN KEY (processed_by_id) REFERENCES auth.users(id);


--
-- Name: join_requests join_requests_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.join_requests
    ADD CONSTRAINT join_requests_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: join_requests join_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.join_requests
    ADD CONSTRAINT join_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE SET NULL;


--
-- Name: publish_logs publish_logs_content_post_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.publish_logs
    ADD CONSTRAINT publish_logs_content_post_id_fkey FOREIGN KEY (content_post_id) REFERENCES public.content_posts(id) ON DELETE CASCADE;


--
-- Name: social_accounts social_accounts_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.social_accounts
    ADD CONSTRAINT social_accounts_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: societies societies_university_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.societies
    ADD CONSTRAINT societies_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;


--
-- Name: tasks tasks_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: transactions transactions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: transactions transactions_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_society_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_society_id_fkey FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: budgets Accountant creates budgets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Accountant creates budgets" ON public.budgets FOR INSERT TO authenticated WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND public.has_role(auth.uid(), 'ACCOUNTANT'::public.app_role)));


--
-- Name: budget_line_items Accountant manages line items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Accountant manages line items" ON public.budget_line_items TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_line_items.budget_id) AND (b.society_id = public.get_user_society(auth.uid())) AND public.has_role(auth.uid(), 'ACCOUNTANT'::public.app_role))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_line_items.budget_id) AND (b.society_id = public.get_user_society(auth.uid())) AND public.has_role(auth.uid(), 'ACCOUNTANT'::public.app_role)))));


--
-- Name: transactions Accountant manages transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Accountant manages transactions" ON public.transactions TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND public.has_role(auth.uid(), 'ACCOUNTANT'::public.app_role))) WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND public.has_role(auth.uid(), 'ACCOUNTANT'::public.app_role)));


--
-- Name: thread_messages Authors or exec delete messages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authors or exec delete messages" ON public.thread_messages FOR DELETE TO authenticated USING (((author_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.threads t
  WHERE ((t.id = thread_messages.thread_id) AND (t.society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))))));


--
-- Name: threads Authors or exec delete threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authors or exec delete threads" ON public.threads FOR DELETE TO authenticated USING (((created_by = auth.uid()) OR ((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))));


--
-- Name: thread_messages Authors update own messages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authors update own messages" ON public.thread_messages FOR UPDATE TO authenticated USING ((author_id = auth.uid())) WITH CHECK ((author_id = auth.uid()));


--
-- Name: events Event managers and execs create events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Event managers and execs create events" ON public.events FOR INSERT TO authenticated WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'EVENT_MANAGER'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: events Event managers and execs update events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Event managers and execs update events" ON public.events FOR UPDATE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'EVENT_MANAGER'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))) WITH CHECK ((society_id = public.get_user_society(auth.uid())));


--
-- Name: api_keys Exec read api keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Exec read api keys" ON public.api_keys FOR SELECT TO authenticated USING ((((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: tasks Execs and event managers create tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Execs and event managers create tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role) OR public.has_role(auth.uid(), 'SECRETARY'::public.app_role) OR public.has_role(auth.uid(), 'EVENT_MANAGER'::public.app_role))));


--
-- Name: events Execs delete events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Execs delete events" ON public.events FOR DELETE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: tasks Execs delete tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Execs delete tasks" ON public.tasks FOR DELETE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role) OR public.has_role(auth.uid(), 'EVENT_MANAGER'::public.app_role))));


--
-- Name: tasks Execs update any task; interns update own status only; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Execs update any task; interns update own status only" ON public.tasks FOR UPDATE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role) OR public.has_role(auth.uid(), 'SECRETARY'::public.app_role) OR public.has_role(auth.uid(), 'EVENT_MANAGER'::public.app_role) OR (public.has_role(auth.uid(), 'INTERN'::public.app_role) AND (assignee_id = auth.uid()))))) WITH CHECK ((society_id = public.get_user_society(auth.uid())));


--
-- Name: content_posts Media+exec create content posts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Media+exec create content posts" ON public.content_posts FOR INSERT TO authenticated WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'MEDIA_HEAD'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: content_posts Media+exec delete content posts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Media+exec delete content posts" ON public.content_posts FOR DELETE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'MEDIA_HEAD'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: social_accounts Media+exec manage social accounts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Media+exec manage social accounts" ON public.social_accounts TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'MEDIA_HEAD'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))) WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'MEDIA_HEAD'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: social_accounts Media+exec read social accounts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Media+exec read social accounts" ON public.social_accounts FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'MEDIA_HEAD'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: content_posts Media+exec update content posts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Media+exec update content posts" ON public.content_posts FOR UPDATE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'MEDIA_HEAD'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))) WITH CHECK ((society_id = public.get_user_society(auth.uid())));


--
-- Name: publish_logs Media+exec view publish logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Media+exec view publish logs" ON public.publish_logs FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'MEDIA_HEAD'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: event_feedback Members delete own feedback; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members delete own feedback" ON public.event_feedback FOR DELETE TO authenticated USING ((user_id = auth.uid()));


--
-- Name: event_rsvps Members delete own rsvp; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members delete own rsvp" ON public.event_rsvps FOR DELETE TO authenticated USING ((user_id = auth.uid()));


--
-- Name: event_rsvps Members insert own rsvp; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members insert own rsvp" ON public.event_rsvps FOR INSERT TO authenticated WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.events e
  WHERE ((e.id = event_rsvps.event_id) AND (e.society_id = public.get_user_society(auth.uid())) AND (e.status = 'APPROVED'::public.event_status))))));


--
-- Name: event_attendance Members self check-in; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members self check-in" ON public.event_attendance FOR INSERT TO authenticated WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.events e
  WHERE ((e.id = event_attendance.event_id) AND (e.society_id = public.get_user_society(auth.uid())) AND (e.status = 'APPROVED'::public.event_status))))));


--
-- Name: event_feedback Members update own feedback; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members update own feedback" ON public.event_feedback FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: event_rsvps Members update own rsvp; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members update own rsvp" ON public.event_rsvps FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: event_feedback Members write own feedback; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members write own feedback" ON public.event_feedback FOR INSERT TO authenticated WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.events e
  WHERE ((e.id = event_feedback.event_id) AND (e.society_id = public.get_user_society(auth.uid())) AND (e.status = 'APPROVED'::public.event_status))))));


--
-- Name: user_roles President or VP assign society roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "President or VP assign society roles" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND (role <> ALL (ARRAY['SUPER_ADMIN'::public.app_role, 'PRESIDENT'::public.app_role, 'VP'::public.app_role])) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: societies President or VP can update own society; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "President or VP can update own society" ON public.societies FOR UPDATE TO authenticated USING (((id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))) WITH CHECK ((id = public.get_user_society(auth.uid())));


--
-- Name: user_roles President or VP delete society roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "President or VP delete society roles" ON public.user_roles FOR DELETE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (role <> ALL (ARRAY['SUPER_ADMIN'::public.app_role, 'PRESIDENT'::public.app_role, 'VP'::public.app_role])) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))));


--
-- Name: join_requests President or VP process join requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "President or VP process join requests" ON public.join_requests FOR UPDATE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))) WITH CHECK ((society_id = public.get_user_society(auth.uid())));


--
-- Name: profiles President or VP update society members; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "President or VP update society members" ON public.profiles FOR UPDATE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))) WITH CHECK ((society_id = public.get_user_society(auth.uid())));


--
-- Name: societies Societies readable by authenticated; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Societies readable by authenticated" ON public.societies FOR SELECT TO authenticated USING (true);


--
-- Name: budget_comments Society finance roles add comments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society finance roles add comments" ON public.budget_comments FOR INSERT TO authenticated WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_comments.budget_id) AND (b.society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'ACCOUNTANT'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))))));


--
-- Name: budgets Society finance roles update budgets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society finance roles update budgets" ON public.budgets FOR UPDATE TO authenticated USING (((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'ACCOUNTANT'::public.app_role) OR public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))) WITH CHECK ((society_id = public.get_user_society(auth.uid())));


--
-- Name: threads Society members create threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members create threads" ON public.threads FOR INSERT TO authenticated WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND (created_by = auth.uid())));


--
-- Name: society_assets Society members read assets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members read assets" ON public.society_assets FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: thread_messages Society members read messages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members read messages" ON public.thread_messages FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.threads t
  WHERE ((t.id = thread_messages.thread_id) AND ((t.society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role))))));


--
-- Name: threads Society members read threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members read threads" ON public.threads FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: society_assets Society members upload assets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members upload assets" ON public.society_assets FOR INSERT TO authenticated WITH CHECK (((society_id = public.get_user_society(auth.uid())) AND (uploaded_by = auth.uid())));


--
-- Name: budget_comments Society members view budget comments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view budget comments" ON public.budget_comments FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_comments.budget_id) AND ((b.society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role))))));


--
-- Name: budgets Society members view budgets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view budgets" ON public.budgets FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: content_posts Society members view content posts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view content posts" ON public.content_posts FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: event_attendance Society members view event attendance; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view event attendance" ON public.event_attendance FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.events e
  WHERE ((e.id = event_attendance.event_id) AND ((e.society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role))))));


--
-- Name: events Society members view events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view events" ON public.events FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: event_feedback Society members view feedback; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view feedback" ON public.event_feedback FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.events e
  WHERE ((e.id = event_feedback.event_id) AND ((e.society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role))))));


--
-- Name: budget_line_items Society members view line items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view line items" ON public.budget_line_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_line_items.budget_id) AND ((b.society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role))))));


--
-- Name: event_rsvps Society members view rsvps; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view rsvps" ON public.event_rsvps FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.events e
  WHERE ((e.id = event_rsvps.event_id) AND ((e.society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role))))));


--
-- Name: tasks Society members view tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view tasks" ON public.tasks FOR SELECT TO authenticated USING ((((society_id = public.get_user_society(auth.uid())) AND (NOT public.has_role(auth.uid(), 'INTERN'::public.app_role))) OR (public.has_role(auth.uid(), 'INTERN'::public.app_role) AND (assignee_id = auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: transactions Society members view transactions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members view transactions" ON public.transactions FOR SELECT TO authenticated USING (((society_id = public.get_user_society(auth.uid())) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: thread_messages Society members write messages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Society members write messages" ON public.thread_messages FOR INSERT TO authenticated WITH CHECK (((author_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.threads t
  WHERE ((t.id = thread_messages.thread_id) AND (t.society_id = public.get_user_society(auth.uid())))))));


--
-- Name: budgets Super admin manages budgets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages budgets" ON public.budgets TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: content_posts Super admin manages content posts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages content posts" ON public.content_posts TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: events Super admin manages events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages events" ON public.events TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: join_requests Super admin manages join requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages join requests" ON public.join_requests TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: profiles Super admin manages profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages profiles" ON public.profiles TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: user_roles Super admin manages roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages roles" ON public.user_roles TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: social_accounts Super admin manages social accounts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages social accounts" ON public.social_accounts TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: societies Super admin manages societies; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages societies" ON public.societies TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: tasks Super admin manages tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages tasks" ON public.tasks TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: universities Super admin manages universities; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin manages universities" ON public.universities TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: audit_logs Super admin reads audit logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin reads audit logs" ON public.audit_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: publish_logs Super admin reads publish logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin reads publish logs" ON public.publish_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: notifications Super admin views all notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admin views all notifications" ON public.notifications FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role));


--
-- Name: universities Universities readable by authenticated; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Universities readable by authenticated" ON public.universities FOR SELECT TO authenticated USING (true);


--
-- Name: society_assets Uploader or exec deletes asset; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Uploader or exec deletes asset" ON public.society_assets FOR DELETE TO authenticated USING (((uploaded_by = auth.uid()) OR ((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role))) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role)));


--
-- Name: join_requests Users create own join request; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users create own join request" ON public.join_requests FOR INSERT TO authenticated WITH CHECK ((user_id = auth.uid()));


--
-- Name: notification_preferences Users insert own notification prefs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users insert own notification prefs" ON public.notification_preferences FOR INSERT TO authenticated WITH CHECK ((user_id = auth.uid()));


--
-- Name: notifications Users mark own notifications read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users mark own notifications read" ON public.notifications FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: notification_preferences Users read own notification prefs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own notification prefs" ON public.notification_preferences FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: notifications Users read own notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: user_roles Users see own roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users see own roles" ON public.user_roles FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role) OR ((society_id IS NOT NULL) AND (society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))));


--
-- Name: notification_preferences Users update own notification prefs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users update own notification prefs" ON public.notification_preferences FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: profiles Users update own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING ((id = auth.uid())) WITH CHECK ((id = auth.uid()));


--
-- Name: join_requests Users view own join requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users view own join requests" ON public.join_requests FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role) OR ((society_id = public.get_user_society(auth.uid())) AND (public.has_role(auth.uid(), 'PRESIDENT'::public.app_role) OR public.has_role(auth.uid(), 'VP'::public.app_role)))));


--
-- Name: profiles Users view own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT TO authenticated USING (((id = auth.uid()) OR public.has_role(auth.uid(), 'SUPER_ADMIN'::public.app_role) OR ((society_id IS NOT NULL) AND (society_id = public.get_user_society(auth.uid())))));


--
-- Name: api_keys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: budget_comments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.budget_comments ENABLE ROW LEVEL SECURITY;

--
-- Name: budget_line_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.budget_line_items ENABLE ROW LEVEL SECURITY;

--
-- Name: budgets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

--
-- Name: content_posts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.content_posts ENABLE ROW LEVEL SECURITY;

--
-- Name: event_attendance; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_attendance ENABLE ROW LEVEL SECURITY;

--
-- Name: event_feedback; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_feedback ENABLE ROW LEVEL SECURITY;

--
-- Name: event_rsvps; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;

--
-- Name: events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

--
-- Name: join_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.join_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_preferences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: publish_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.publish_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: rate_limits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

--
-- Name: social_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: societies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;

--
-- Name: society_assets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.society_assets ENABLE ROW LEVEL SECURITY;

--
-- Name: tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: thread_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.thread_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: threads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.threads ENABLE ROW LEVEL SECURITY;

--
-- Name: transactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: universities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.universities ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict os7UYqVtHy2IfMk5JTYgrhQo2zHHOHas8b5zKCPoL3DeYlYQfS8jy0zhouyEeLQ

